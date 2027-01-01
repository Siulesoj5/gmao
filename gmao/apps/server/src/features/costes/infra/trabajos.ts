import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, filtroOrg, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalId, optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { ajustesDe } from '../../organizaciones/infra/ajustes.ts';
import { aprobacionesNecesarias, comprobarAprobador } from '../../ordenes/domain/externos.ts';
import { SQL_COSTE_TOTAL, tarifaDe } from '../domain/coste.ts';
import { CLASES_LINEA, type ClaseLinea, importeLinea, totales } from '../domain/trabajos.ts';
import { equipoTecnico } from './tarifas.ts';

/** Presupuestos detallados de trabajos, con sus versiones y su aprobación. Se monta en /api/costes. */
export const trabajos = new Hono<AppEnv>();

type Ficha = OpResponse<'getCostesTrabajosById'>;
type Version = Ficha['versiones'][number];
type Linea = Version['lineas'][number];
type LineaNueva = Omit<Linea, 'importe' | 'unidad_obra_id' | 'unidad_version'>;

/** Los de su organización; quien solo ve algunas máquinas, los de esas. `x` es el presupuesto. */
const visibles = (u: SessionUser): string =>
  `${filtroOrg(u, 'x')}${
    u.activos ? ` AND x.activo_id IN (SELECT a.id FROM activos a WHERE ${filtroActivos(u)})` : ''
  }`;

const COLUMNAS = `x.id, x.nombre, x.activo_id, a.codigo AS activo_codigo, a.nombre AS activo_nombre, x.orden_id,
  o.titulo AS orden, x.cancelado, x.cancelado_motivo, x.creado, p.nombre AS creado_por`;
const DESDE = `trabajo_presupuestos x LEFT JOIN activos a ON a.id = x.activo_id LEFT JOIN ordenes o ON o.id = x.orden_id
  LEFT JOIN usuarios p ON p.id = x.creado_por`;

async function buscar(c: Context<AppEnv>, abierto = false) {
  const u = c.get('user');
  const x =
    (await c.env.DB.prepare(`SELECT ${COLUMNAS} FROM ${DESDE} WHERE x.id = ? AND ${visibles(u)}`)
      .bind(param(c))
      .first<Omit<Ficha, 'versiones' | 'real'>>()) ?? fail(404, 'Ese presupuesto no existe');
  if (abierto && x.cancelado) fail(409, 'Ese presupuesto está cancelado');
  return x;
}

async function versionesDe(db: D1Database, id: number): Promise<Version[]> {
  const [{ results: versiones }, { results: lineas }] = await Promise.all([
    db
      .prepare(
        `SELECT v.id, v.version, v.estado, v.descuento, v.indirectos, v.imprevistos, v.margen, v.impuesto, v.motivo,
           v.creado, v.creado_por AS creado_por_id, p.nombre AS creado_por, f.nombre AS primera_por,
           v.primera_por AS primera_por_id, v.decidido, d.nombre AS decidido_por, v.decision
         FROM trabajo_presupuesto_versiones v LEFT JOIN usuarios p ON p.id = v.creado_por
         LEFT JOIN usuarios f ON f.id = v.primera_por LEFT JOIN usuarios d ON d.id = v.decidido_por
         WHERE v.presupuesto_id = ? ORDER BY v.version DESC`,
      )
      .bind(id)
      .all<Omit<Version, 'lineas' | 'totales'>>(),
    db
      .prepare(
        `SELECT l.version_id, l.capitulo, l.clase, l.concepto, l.unidad_version_id, w.unidad_id AS unidad_obra_id,
           w.version AS unidad_version, l.oferta_id, l.cantidad, l.unidad, l.precio
         FROM trabajo_presupuesto_lineas l JOIN trabajo_presupuesto_versiones v ON v.id = l.version_id
         LEFT JOIN unidad_obra_versiones w ON w.id = l.unidad_version_id
         WHERE v.presupuesto_id = ? ORDER BY l.version_id, l.posicion`,
      )
      .bind(id)
      .all<Omit<Linea, 'importe'> & { version_id: number }>(),
  ]);
  return versiones.map((v) => {
    const suyas = lineas.filter((l) => l.version_id === v.id).map(({ version_id: _, ...l }) => (void _, l));
    return { ...v, lineas: suyas.map((l) => ({ ...l, importe: importeLinea(l) })), totales: totales(suyas, v) };
  });
}

/** La máquina y la orden del trabajo. Con orden, la máquina es la suya. */
async function leerDestino(c: Context<AppEnv>, b: Record<string, unknown>) {
  const db = c.env.DB;
  const u = c.get('user');
  const orden_id = optionalId(b.orden_id, 'Orden');
  let activo_id = optionalId(b.activo_id, 'Máquina');
  if (orden_id !== null) {
    const o = await db
      .prepare(
        `SELECT o.activo_id FROM ordenes o JOIN activos a ON a.id = o.activo_id WHERE o.id = ? AND ${filtroActivos(u)}`,
      )
      .bind(orden_id)
      .first<{ activo_id: number }>();
    activo_id = (o ?? fail(400, 'Esa orden no existe')).activo_id;
  } else if (activo_id !== null) {
    const a = await db
      .prepare(`SELECT 1 FROM activos a WHERE a.id = ? AND ${filtroActivos(u)}`)
      .bind(activo_id)
      .first();
    if (!a) fail(400, 'Esa máquina no existe');
  } else if (u.activos) fail(400, 'Elige la máquina');
  return { nombre: text(b.nombre, 'el nombre', 160), activo_id, orden_id };
}

/** Comprueba lo que se manda de una versión. El precio de una unidad de obra o de una oferta es el suyo de ahora. */
async function leerVersion(c: Context<AppEnv>, b: Record<string, unknown>, orden: number | null) {
  const db = c.env.DB;
  const lista = Array.isArray(b.lineas) ? (b.lineas as Record<string, unknown>[]) : [];
  if (!lista.length) fail(400, 'Apunta al menos una línea');
  if (lista.length > 300) fail(400, 'Como mucho, 300 líneas');
  const ids = (k: string) => JSON.stringify(lista.map((l) => Number(l[k]) || 0));
  const [{ results: unidades }, { results: ofertas }] = await Promise.all([
    db
      .prepare(
        `SELECT x.id, x.codigo, x.nombre, x.unidad, v.id AS version_id, v.precio FROM unidades_obra x
         JOIN unidad_obra_versiones v ON v.unidad_id = x.id AND v.estado = 'vigente'
         WHERE x.organizacion_id = ? AND x.id IN (SELECT value FROM json_each(?))`,
      )
      .bind(orgDe(c.get('user')), ids('unidad_obra_id'))
      .all<{ id: number; codigo: string; nombre: string; unidad: string; version_id: number; precio: number }>(),
    db
      .prepare(
        `SELECT f.id, f.importe, f.version, p.nombre AS proveedor FROM ofertas f JOIN proveedores p ON p.id = f.proveedor_id
         WHERE f.orden_id = ? AND f.importe IS NOT NULL AND f.id IN (SELECT value FROM json_each(?))`,
      )
      .bind(orden, ids('oferta_id'))
      .all<{ id: number; importe: number; version: number; proveedor: string }>(),
  ]);
  const lineas = lista.map((l): LineaNueva => {
    const clase: ClaseLinea = oneOf(l.clase, CLASES_LINEA, 'Qué es');
    const cantidad = optionalNumber(l.cantidad, 'Cantidad', 0.000001, 10_000_000) ?? fail(400, 'Falta una cantidad');
    const comun = {
      clase,
      cantidad,
      capitulo: optionalText(l.capitulo, 100),
      unidad_version_id: null,
      oferta_id: null,
    };
    if (clase === 'unidad') {
      const x =
        unidades.find((x) => x.id === Number(l.unidad_obra_id)) ?? fail(400, 'Elige una unidad de obra aprobada');
      const concepto = `${x.codigo} · ${x.nombre}`;
      return { ...comun, concepto, unidad: x.unidad, precio: x.precio, unidad_version_id: x.version_id };
    }
    if (clase === 'oferta') {
      const f =
        ofertas.find((f) => f.id === Number(l.oferta_id)) ?? fail(400, 'Esa oferta no es de la orden de este trabajo');
      const concepto = `Oferta de ${f.proveedor}${f.version > 1 ? `, versión ${f.version}` : ''}`;
      return { ...comun, cantidad: 1, concepto, unidad: 'ud', precio: f.importe, oferta_id: f.id };
    }
    return {
      ...{ ...comun, concepto: text(l.concepto, 'qué es cada línea', 200), unidad: text(l.unidad, 'la unidad', 20) },
      precio: optionalNumber(l.precio, 'Precio', 0, 100_000_000),
    };
  });
  const tanto = (k: string, nombre: string, max = 1000) => optionalNumber(b[k], nombre, 0, max) ?? 0;
  return {
    lineas,
    ...{ descuento: tanto('descuento', 'Descuento', 100), indirectos: tanto('indirectos', 'Gastos indirectos') },
    ...{ imprevistos: tanto('imprevistos', 'Imprevistos'), margen: tanto('margen', 'Margen') },
    ...{ impuesto: tanto('impuesto', 'Impuestos', 100), motivo: optionalText(b.motivo, 300) },
  };
}

type VersionNueva = Awaited<ReturnType<typeof leerVersion>>;

/** Pone esa versión en borrador, en lugar del borrador que hubiera. `id` nulo: el último presupuesto creado. */
function sentenciasBorrador(
  db: D1Database,
  id: number | null,
  v: VersionNueva,
  usuario: number,
): D1PreparedStatement[] {
  const ID = 'COALESCE(?1, (SELECT MAX(id) FROM trabajo_presupuestos))';
  return [
    db
      .prepare(`DELETE FROM trabajo_presupuesto_versiones WHERE estado = 'borrador' AND presupuesto_id = ${ID}`)
      .bind(id),
    db
      .prepare(
        `INSERT INTO trabajo_presupuesto_versiones (presupuesto_id, version, descuento, indirectos, imprevistos, margen,
           impuesto, motivo, creado_por)
         SELECT ${ID}, COALESCE((SELECT MAX(version) FROM trabajo_presupuesto_versiones WHERE presupuesto_id = ${ID}), 0) + 1,
           ?2, ?3, ?4, ?5, ?6, ?7, ?8`,
      )
      .bind(id, v.descuento, v.indirectos, v.imprevistos, v.margen, v.impuesto, v.motivo, usuario),
    db
      .prepare(
        `INSERT INTO trabajo_presupuesto_lineas (version_id, posicion, capitulo, clase, concepto, unidad_version_id,
           oferta_id, cantidad, unidad, precio)
         SELECT (SELECT MAX(id) FROM trabajo_presupuesto_versiones), j.key, j.value ->> 'capitulo', j.value ->> 'clase',
           j.value ->> 'concepto', j.value ->> 'unidad_version_id', j.value ->> 'oferta_id', j.value ->> 'cantidad',
           j.value ->> 'unidad', j.value ->> 'precio' FROM json_each(?) j`,
      )
      .bind(JSON.stringify(v.lineas)),
  ];
}

async function crear(c: Context<AppEnv>, d: Awaited<ReturnType<typeof leerDestino>>, v: VersionNueva): Promise<number> {
  const db = c.env.DB;
  const u = c.get('user');
  const [r] = await db.batch<{ id: number }>([
    db
      .prepare(
        `INSERT INTO trabajo_presupuestos (organizacion_id, nombre, activo_id, orden_id, creado_por)
         VALUES (?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(orgDe(u), d.nombre, d.activo_id, d.orden_id, u.id),
    ...sentenciasBorrador(db, null, v, u.id),
  ]);
  return r!.results[0]!.id;
}

trabajos.get('/trabajos', async (c) => {
  const orden = Number(c.req.query('orden_id')) || 0;
  const { results } = await c.env.DB.prepare(
    `SELECT x.id, x.nombre, a.codigo AS activo_codigo, x.orden_id, x.cancelado IS NOT NULL AS cancelado, x.creado,
       v.version, v.estado, v.coste, w.coste AS aprobado
     FROM trabajo_presupuestos x LEFT JOIN activos a ON a.id = x.activo_id
     JOIN trabajo_presupuesto_versiones v ON v.presupuesto_id = x.id
       AND v.version = (SELECT MAX(y.version) FROM trabajo_presupuesto_versiones y WHERE y.presupuesto_id = x.id)
     LEFT JOIN trabajo_presupuesto_versiones w ON w.presupuesto_id = x.id AND w.estado = 'aprobado'
     WHERE ${visibles(c.get('user'))} AND (?1 = 0 OR x.orden_id = ?1) ORDER BY x.id DESC LIMIT 500`,
  )
    .bind(orden)
    .all<Omit<OpResponse<'getCostesTrabajos'>[number], 'cancelado'> & { cancelado: number }>();
  return reply<'getCostesTrabajos'>(
    c,
    results.map((x) => ({ ...x, cancelado: Boolean(x.cancelado) })),
  );
});

/** Líneas que se pueden traer: lo que lleva una gama y las ofertas de la orden. No reserva ni compromete nada. */
trabajos.get('/trabajos/sugerencias', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const gama = Number(c.req.query('gama_id')) || 0;
  const orden = Number(c.req.query('orden_id')) || 0;
  const [g, { results: repuestos }, { results: ofertas }, equipo] = await Promise.all([
    db
      .prepare('SELECT nombre, especialidad, horas_estimadas AS horas FROM gamas WHERE id = ?')
      .bind(gama)
      .first<{ nombre: string; especialidad: string; horas: number | null }>(),
    db
      .prepare(
        `SELECT r.codigo, r.descripcion, r.unidad, r.precio, gr.cantidad FROM gama_repuestos gr
         JOIN repuestos r ON r.id = gr.repuesto_id WHERE gr.gama_id = ? ORDER BY r.codigo`,
      )
      .bind(gama)
      .all<{ codigo: string; descripcion: string; unidad: string; precio: number; cantidad: number }>(),
    db
      .prepare(
        `SELECT f.id, f.version, f.importe, f.excluye, p.nombre AS proveedor FROM ofertas f
         JOIN proveedores p ON p.id = f.proveedor_id JOIN ordenes o ON o.id = f.orden_id JOIN activos a ON a.id = o.activo_id
         WHERE f.orden_id = ? AND f.importe IS NOT NULL AND f.estado IN ('recibida', 'elegida') AND ${filtroActivos(u)}
         ORDER BY f.importe`,
      )
      .bind(orden)
      .all<OpResponse<'getCostesTrabajosSugerencias'>['ofertas'][number]>(),
    equipoTecnico(db, orgDe(u)),
  ]);
  const conTarifa = equipo.filter((x) => x.coste_hora > 0);
  return reply<'getCostesTrabajosSugerencias'>(c, {
    lineas: g
      ? [
          ...(g.horas
            ? [
                {
                  ...{ clase: 'mano_obra' as const, concepto: g.nombre, cantidad: g.horas, unidad: 'h' },
                  precio: tarifaDe(conTarifa, g.especialidad),
                },
              ]
            : []),
          ...repuestos.map((r) => ({
            ...{ clase: 'material' as const, concepto: `${r.codigo} · ${r.descripcion}`, cantidad: r.cantidad },
            ...{ unidad: r.unidad, precio: r.precio || null },
          })),
        ]
      : [],
    ofertas,
  });
});

trabajos.post('/trabajos', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const b = await readOpBody<'postCostesTrabajos'>(c);
  const d = await leerDestino(c, b);
  const id = await crear(c, d, await leerVersion(c, b, d.orden_id));
  return reply<'postCostesTrabajos'>(c, { id }, 201);
});

trabajos.get('/trabajos/:id', async (c) => {
  const db = c.env.DB;
  const x = await buscar(c);
  const [versiones, real] = await Promise.all([
    versionesDe(db, x.id),
    db
      .prepare(`SELECT o.estado, ${SQL_COSTE_TOTAL} AS coste FROM ordenes o WHERE o.id = ?`)
      .bind(x.orden_id)
      .first<{ estado: string; coste: number }>(),
  ]);
  return reply<'getCostesTrabajosById'>(c, {
    ...x,
    versiones,
    real: real && {
      coste: Math.round(real.coste * 100) / 100,
      terminada: ['terminada', 'cerrada'].includes(real.estado),
    },
  });
});

/** El nombre y a qué corresponde. Se puede unir a su orden más tarde, y sigue siendo el mismo presupuesto. */
trabajos.put('/trabajos/:id', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const x = await buscar(c, true);
  const d = await leerDestino(c, await readOpBody<'putCostesTrabajosById'>(c));
  if (d.orden_id !== x.orden_id) {
    const conOferta = await db
      .prepare(
        `SELECT 1 FROM trabajo_presupuesto_lineas l JOIN trabajo_presupuesto_versiones v ON v.id = l.version_id
         WHERE v.presupuesto_id = ? AND l.oferta_id IS NOT NULL`,
      )
      .bind(x.id)
      .first();
    if (conOferta) fail(409, 'Lleva ofertas de su orden: no se puede pasar a otra');
  }
  await db
    .prepare('UPDATE trabajo_presupuestos SET nombre = ?, activo_id = ?, orden_id = ? WHERE id = ?')
    .bind(d.nombre, d.activo_id, d.orden_id, x.id)
    .run();
  return reply<'putCostesTrabajosById'>(c, { ok: true });
});

trabajos.put('/trabajos/:id/borrador', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const x = await buscar(c, true);
  const v = await leerVersion(c, await readOpBody<'putCostesTrabajosByIdBorrador'>(c), x.orden_id);
  const { results } = await db
    .prepare('SELECT estado FROM trabajo_presupuesto_versiones WHERE presupuesto_id = ?')
    .bind(x.id)
    .all<{ estado: string }>();
  if (results.some((w) => w.estado === 'revision')) fail(409, 'Está esperando aprobación: retíralo antes de cambiarlo');
  if (results.some((w) => w.estado !== 'borrador') && !v.motivo) fail(400, 'Di por qué se cambia');
  await db.batch(sentenciasBorrador(db, x.id, v, c.get('user').id));
  return reply<'putCostesTrabajosByIdBorrador'>(c, { ok: true });
});

const enlace = (id: number) => `/costes/trabajos/${id}`;
/** Deja aprobada esa versión y sustituida la que lo estaba. */
const sentenciasAprobar = (db: D1Database, presupuesto: number, version: number, usuario: number, decision: string) => [
  db
    .prepare(
      "UPDATE trabajo_presupuesto_versiones SET estado = 'sustituido' WHERE presupuesto_id = ? AND estado = 'aprobado'",
    )
    .bind(presupuesto),
  db
    .prepare(
      "UPDATE trabajo_presupuesto_versiones SET estado = 'aprobado', decidido = ?, decidido_por = ?, decision = ? WHERE id = ?",
    )
    .bind(nowStamp(), usuario, decision, version),
];

/** Lo manda a aprobar. Si es menor de lo que hay que aprobar, queda aprobado. */
trabajos.post('/trabajos/:id/enviar', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const x = await buscar(c, true);
  const v =
    (await versionesDe(db, x.id)).find((w) => w.estado === 'borrador') ??
    fail(409, 'No hay ningún borrador que mandar');
  if (v.totales.sin_precio) fail(409, 'Hay líneas sin precio: ponlo antes de mandarlo');
  const { coste } = v.totales;
  const umbral = Number((await ajustesDe(db, org)).umbral_aprobacion_gasto) || 0;
  const directo = coste < umbral;
  await db.batch([
    exigir(db, "(SELECT estado FROM trabajo_presupuesto_versiones WHERE id = ?) = 'borrador'", v.id),
    db
      .prepare("UPDATE trabajo_presupuesto_versiones SET estado = 'revision', coste = ? WHERE id = ?")
      .bind(coste, v.id),
    ...(directo
      ? sentenciasAprobar(db, x.id, v.id, u.id, 'No llega al importe que hay que aprobar')
      : sentenciasNotificar(db, {
          ...{ para: 'compras.aprobar', organizacion: org, tipo: 'compra', salvo: u.id, enlace: enlace(x.id) },
          texto: `Presupuesto por aprobar: ${x.nombre}`.slice(0, 300),
        })),
    auditar(c, {
      ...{ organizacion_id: org, accion: 'costes.enviar_trabajo', modulo: 'costes', objeto: `presupuesto:${x.id}` },
      ...{ detalle: `${x.nombre}, versión ${v.version}: ${coste} €`, motivo: v.motivo },
    }),
  ]);
  return reply<'postCostesTrabajosByIdEnviar'>(c, { aprobado: directo });
});

/** Aprobar, rechazar o retirar lo que espera. Quien lo escribió no lo aprueba; si es grande, hacen falta dos. */
trabajos.post('/trabajos/:id/decidir', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  // Retirarlo es de quien lleva los presupuestos; decidirlo, de quien aprueba los gastos.
  if (!tiene(u, 'compras.aprobar')) requirePermiso(c, 'costes.gestionar');
  const x = await buscar(c, true);
  const b = await readOpBody<'postCostesTrabajosByIdDecidir'>(c);
  const accion = oneOf(b.accion, ['aprobar', 'rechazar', 'retirar'] as const, 'Qué se hace');
  requirePermiso(c, accion === 'retirar' ? 'costes.gestionar' : 'compras.aprobar');
  const v =
    (await versionesDe(db, x.id)).find((w) => w.estado === 'revision') ?? fail(409, 'No hay nada esperando aprobación');
  if (b.version !== v.version) fail(409, 'Lo que esperaba era otra versión: ábrelo otra vez');
  const motivo = optionalText(b.motivo, 300);
  const sigue = exigir(
    db,
    "(SELECT estado || COALESCE(primera_por, '') FROM trabajo_presupuesto_versiones WHERE id = ?) = ?",
    v.id,
    `revision${v.primera_por_id ?? ''}`,
  );
  const apunte = (que: string) =>
    auditar(c, {
      ...{ organizacion_id: org, accion: `costes.${accion}_trabajo`, modulo: 'costes', objeto: `presupuesto:${x.id}` },
      ...{ detalle: `${x.nombre}, versión ${v.version}: ${v.totales.coste} €${que}`, motivo },
    });
  const avisar = (texto: string) =>
    v.creado_por_id === null
      ? []
      : sentenciasNotificar(db, {
          ...{ para: [v.creado_por_id], organizacion: org, tipo: 'compra', salvo: u.id, enlace: enlace(x.id) },
          texto: texto.slice(0, 300),
        });
  if (accion === 'retirar') {
    await db.batch([
      sigue,
      db
        .prepare(
          "UPDATE trabajo_presupuesto_versiones SET estado = 'borrador', coste = NULL, primera_por = NULL WHERE id = ?",
        )
        .bind(v.id),
      apunte(''),
    ]);
    return reply<'postCostesTrabajosByIdDecidir'>(c, { estado: 'borrador', faltan: 0 });
  }
  if (accion === 'rechazar') {
    await db.batch([
      sigue,
      db
        .prepare(
          "UPDATE trabajo_presupuesto_versiones SET estado = 'rechazado', decidido = ?, decidido_por = ?, decision = ? WHERE id = ?",
        )
        .bind(nowStamp(), u.id, text(b.motivo, 'por qué se rechaza', 300), v.id),
      ...avisar(`Presupuesto rechazado: ${x.nombre}`),
      apunte(''),
    ]);
    return reply<'postCostesTrabajosByIdDecidir'>(c, { estado: 'rechazado', faltan: 0 });
  }
  const ya = v.primera_por_id === null ? [] : [v.primera_por_id];
  comprobarAprobador(u.id, v.creado_por_id, ya);
  const doble = Number((await ajustesDe(db, org)).umbral_doble_aprobacion) || 0;
  const faltan = Math.max(0, aprobacionesNecesarias(v.totales.coste, doble) - ya.length - 1);
  await db.batch([
    sigue,
    ...(faltan
      ? [db.prepare('UPDATE trabajo_presupuesto_versiones SET primera_por = ? WHERE id = ?').bind(u.id, v.id)]
      : [...sentenciasAprobar(db, x.id, v.id, u.id, motivo), ...avisar(`Presupuesto aprobado: ${x.nombre}`)]),
    apunte(faltan ? ', falta otra persona' : ''),
  ]);
  return reply<'postCostesTrabajosByIdDecidir'>(c, { estado: faltan ? 'revision' : 'aprobado', faltan });
});

trabajos.post('/trabajos/:id/cancelar', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const x = await buscar(c, true);
  const motivo = text((await readOpBody<'postCostesTrabajosByIdCancelar'>(c)).motivo, 'por qué se cancela', 300);
  await db.batch([
    exigir(db, '(SELECT cancelado FROM trabajo_presupuestos WHERE id = ?) IS NULL', x.id),
    db
      .prepare('UPDATE trabajo_presupuestos SET cancelado = ?, cancelado_por = ?, cancelado_motivo = ? WHERE id = ?')
      .bind(nowStamp(), u.id, motivo, x.id),
    auditar(c, {
      ...{ organizacion_id: orgDe(u), accion: 'costes.cancelar_trabajo', modulo: 'costes', motivo },
      ...{ objeto: `presupuesto:${x.id}`, detalle: x.nombre },
    }),
  ]);
  return reply<'postCostesTrabajosByIdCancelar'>(c, { ok: true });
});

/** Otro igual para otro trabajo. Las unidades de obra entran con su precio de ahora, y las ofertas no se copian. */
trabajos.post('/trabajos/:id/copiar', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const x = await buscar(c);
  const d = await leerDestino(c, { ...(await readOpBody<'postCostesTrabajosByIdCopiar'>(c)), orden_id: null });
  const v = (await versionesDe(db, x.id))[0]!;
  const nueva = await leerVersion(
    c,
    { ...v, motivo: '', lineas: v.lineas.map((l) => (l.clase === 'oferta' ? { ...l, clase: 'servicio' } : l)) },
    null,
  );
  return reply<'postCostesTrabajosByIdCopiar'>(c, { id: await crear(c, d, nueva) }, 201);
});
