import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, filtroActivos, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  isoDate,
  nowStamp,
  oneOf,
  optionalId,
  optionalInteger,
  optionalNumber,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import { ubicacionExiste } from '../../activos/infra/d1-repo.ts';
import { comprobarPersona } from '../../mejora/infra/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { comprobarProveedor } from '../../proveedores/infra/http.ts';
import { aptitud, dudaDesde, llegoMal, sumarMeses } from '../domain/aptitud.ts';
import { decidir, errorDe, type Resultado } from '../domain/decision.ts';
import { derivas, sugerir } from '../domain/deriva.ts';
import { actuacionesVivas } from './consultas.ts';
import { estudiosMedicion } from './estudios.ts';

/** Aparatos de medida: si se puede medir con ellos y qué se ha comprobado. En /api/instrumentos. */
export const instrumentos = new Hono<AppEnv>();
instrumentos.use('*', conPermiso('preventivo.ver'));
instrumentos.route('/:id/estudios', estudiosMedicion);

type Fila = OpResponse<'getInstrumentos'>[number];
type Ficha = OpResponse<'getInstrumentosById'>;
type Guardado = Omit<Fila, 'aptitud' | 'motivo' | 'vence'>;

function agrupar<T>(xs: readonly T[], clave: (x: T) => number): Map<number, T[]> {
  const m = new Map<number, T[]>();
  for (const x of xs) m.set(clave(x), [...(m.get(clave(x)) ?? []), x]);
  return m;
}
const hoy = () => nowStamp().slice(0, 10);
const COLUMNAS = `i.id, i.codigo, i.nombre, i.repuesto_id, r.codigo AS repuesto, i.numero_serie, i.magnitud,
  m.nombre AS magnitud_nombre, i.es_patron, i.clase, m.unidad, i.rango_min, i.rango_max, i.resolucion, i.error_maximo,
  i.incertidumbre_maxima, i.regla, i.cada_meses, i.cada_motivo, i.ubicacion_id, ub.nombre AS ubicacion, i.custodio_id,
  u.nombre AS custodio, i.estado, i.estado_motivo, i.restriccion`;
const DESDE = `instrumentos i JOIN magnitudes m ON m.codigo = i.magnitud LEFT JOIN repuestos r ON r.id = i.repuesto_id
  LEFT JOIN ubicaciones ub ON ub.id = i.ubicacion_id LEFT JOIN usuarios u ON u.id = i.custodio_id`;

instrumentos.get('/', async (c) => {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const [{ results }, actos] = await Promise.all([
    db
      .prepare(
        `SELECT ${COLUMNAS} FROM ${DESDE} WHERE i.organizacion_id = ?1 AND (?2 IS NULL OR i.magnitud = ?2)
           AND (?3 IS NULL OR m.unidad = ?3)
         ORDER BY i.estado = 'retirado', i.codigo LIMIT 1000`,
      )
      .bind(org, c.req.query('magnitud') || null, c.req.query('unidad') || null)
      .all<Guardado>(),
    actuacionesVivas(db, org),
  ]);
  const de = agrupar(actos, (a) => a.instrumento_id);
  return reply<'getInstrumentos'>(
    c,
    results.map((x) => ({ ...x, ...aptitud(x, de.get(x.id) ?? [], hoy()) })),
  );
});

const buscar = async (c: Context<AppEnv>): Promise<Guardado> =>
  (await c.env.DB.prepare(`SELECT ${COLUMNAS} FROM ${DESDE} WHERE i.id = ? AND i.organizacion_id = ?`)
    .bind(param(c), orgDe(c.get('user')))
    .first<Guardado>()) ?? fail(404, 'Ese aparato no existe');

instrumentos.get('/:id', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const x = await buscar(c);
  const [vivas, actos, puntos, impactos] = await Promise.all([
    actuacionesVivas(db, orgDe(u), x.id),
    db
      .prepare(
        `SELECT z.id, z.tipo, z.fecha, z.proveedor_id, p.nombre AS proveedor, z.metodo, z.condiciones, z.patron_id,
           pt.codigo AS patron, z.certificado, z.error_maximo, z.regla, z.resultado_antes, z.resultado, z.vence, z.nota,
           q.nombre AS usuario, z.anulada, z.anulada_motivo
         FROM instrumento_actuaciones z LEFT JOIN proveedores p ON p.id = z.proveedor_id
         LEFT JOIN instrumentos pt ON pt.id = z.patron_id LEFT JOIN usuarios q ON q.id = z.usuario_id
         WHERE z.instrumento_id = ? ORDER BY z.fecha DESC, z.id DESC LIMIT 100`,
      )
      .bind(x.id)
      .all<Omit<Ficha['actuaciones'][number], 'resultados'>>(),
    db
      .prepare(
        `SELECT y.actuacion_id, y.momento, y.referencia, y.indicacion, y.incertidumbre, y.factor_k
         FROM instrumento_actuaciones z JOIN instrumento_resultados y ON y.actuacion_id = z.id
         WHERE z.instrumento_id = ? ORDER BY y.id LIMIT 2000`,
      )
      .bind(x.id)
      .all<Omit<Ficha['actuaciones'][number]['resultados'][number], 'error'> & { actuacion_id: number }>(),
    db
      .prepare(
        `SELECT y.id, COALESCE(l.fecha, date(t.hecho), date(cm.creado)) AS fecha,
           CASE WHEN y.repetida IS NULL THEN COALESCE(l.valor, t.valor, cm.valor) END AS valor, l.punto_id, t.orden_id,
           cm.control_id, COALESCE(pm.nombre, t.texto, cp.nombre || ', pieza ' || cm.pieza) AS que,
           a.codigo AS activo, y.evaluacion, y.nota, y.repetida, q.nombre AS usuario
         FROM instrumento_actuaciones z JOIN instrumento_impactos y ON y.actuacion_id = z.id
         LEFT JOIN lecturas l ON l.id = y.lectura_id LEFT JOIN puntos_medida pm ON pm.id = l.punto_id
         LEFT JOIN orden_tareas t ON t.id = y.tarea_id
         LEFT JOIN control_medidas cm ON cm.id = y.medida_id LEFT JOIN controles k ON k.id = cm.control_id
         LEFT JOIN control_planes cp ON cp.id = k.plan_id LEFT JOIN ordenes o ON o.id = COALESCE(t.orden_id, k.orden_id)
         LEFT JOIN activos a ON a.id = COALESCE(pm.activo_id, o.activo_id) LEFT JOIN usuarios q ON q.id = y.usuario_id
         WHERE z.instrumento_id = ? AND z.anulada IS NULL AND (k.revision_id IS NOT NULL OR ${filtroActivos(u)})
         ORDER BY y.evaluacion IS NOT NULL OR y.repetida IS NOT NULL, fecha DESC, y.id DESC LIMIT 500`,
      )
      .bind(x.id)
      .all<Ficha['impactos'][number]>(),
  ]);
  const de = agrupar(puntos.results, (p) => p.actuacion_id);
  const comprobadas = actos.results
    .filter((a) => !a.anulada)
    .map((a) => ({
      ...a,
      antes: (de.get(a.id) ?? []).filter((p) => p.momento === 'antes'),
      despues: (de.get(a.id) ?? []).filter((p) => p.momento === 'despues'),
    }));
  const ds = derivas(comprobadas, x.error_maximo);
  return reply<'getInstrumentosById'>(c, {
    ...{
      ...x,
      ...aptitud(x, vivas, hoy()),
      impactos: impactos.results,
      puede_cambiar: tiene(u, 'preventivo.gestionar'),
    },
    ...{ derivas: ds, sugerencia: x.estado === 'en_uso' ? sugerir(comprobadas, x.cada_meses, ds) : null },
    actuaciones: actos.results.map((a) => ({
      ...a,
      resultados: (de.get(a.id) ?? []).map((p) => ({
        momento: p.momento,
        referencia: p.referencia,
        indicacion: p.indicacion,
        incertidumbre: p.incertidumbre,
        factor_k: p.factor_k,
        error: errorDe(p),
      })),
    })),
  });
});

async function campos(c: Context<AppEnv>, id: number | null) {
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postInstrumentos'>(c);
  const f = {
    codigo: text(b.codigo, 'el código', 40),
    nombre: text(b.nombre, 'el nombre', 120),
    repuesto_id: optionalId(b.repuesto_id, 'Artículo'),
    numero_serie: optionalText(b.numero_serie, 80),
    magnitud: text(b.magnitud, 'qué mide', 20),
    es_patron: b.es_patron ? 1 : 0,
    clase: optionalText(b.clase, 60),
    rango_min: optionalNumber(b.rango_min, 'Desde', -1e9, 1e9),
    rango_max: optionalNumber(b.rango_max, 'Hasta', -1e9, 1e9),
    resolucion: optionalNumber(b.resolucion, 'Resolución', 0, 1e9),
    error_maximo: optionalNumber(b.error_maximo, 'Error permitido', 0, 1e9) || fail(400, 'Falta el error permitido'),
    incertidumbre_maxima: optionalNumber(b.incertidumbre_maxima, 'Incertidumbre', 0, 1e9),
    regla: oneOf(b.regla ?? 'simple', ['simple', 'guarda'] as const, 'Cómo se decide'),
    cada_meses:
      optionalInteger(b.cada_meses, 'Cada cuántos meses', 1, 120) ?? fail(400, 'Falta cada cuánto se calibra'),
    cada_motivo: text(b.cada_motivo, 'por qué cada ese tiempo', 300),
    ubicacion_id: optionalId(b.ubicacion_id, 'Ubicación'),
    custodio_id: optionalId(b.custodio_id, 'Quién lo guarda'),
    restriccion: optionalText(b.restriccion, 300),
  };
  if (f.rango_min !== null && f.rango_max !== null && f.rango_min >= f.rango_max)
    fail(400, 'El rango está al revés: «desde» tiene que ser menor que «hasta»');
  if (!(await db.prepare('SELECT 1 FROM magnitudes WHERE codigo = ?').bind(f.magnitud).first()))
    fail(400, 'Esa magnitud no existe');
  if (
    f.repuesto_id !== null &&
    !(await db.prepare(`SELECT 1 FROM repuestos WHERE id = ? AND clase = 'instrumento'`).bind(f.repuesto_id).first())
  )
    fail(400, 'Ese artículo no es un instrumento del almacén');
  await ubicacionExiste(db, f.ubicacion_id, u);
  await comprobarPersona(db, f.custodio_id, org);
  if (
    await db
      .prepare('SELECT 1 FROM instrumentos WHERE organizacion_id = ? AND lower(codigo) = lower(?) AND id <> ?')
      .bind(org, f.codigo, id ?? 0)
      .first()
  )
    fail(409, 'Ya hay un aparato con ese código');
  return f;
}

instrumentos.post('/', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const f = { ...(await campos(c, null)), organizacion_id: orgDe(c.get('user')) };
  const r = await c.env.DB.prepare(
    `INSERT INTO instrumentos (${Object.keys(f).join(', ')}) VALUES (${Object.keys(f)
      .map(() => '?')
      .join(', ')})`,
  )
    .bind(...Object.values(f))
    .run();
  const id = r.meta.last_row_id;
  await auditar(c, {
    accion: 'instrumentos.crear',
    modulo: 'mejora',
    objeto: `instrumento:${id}`,
    detalle: f.codigo,
  }).run();
  return reply<'postInstrumentos'>(c, { id }, 201);
});

instrumentos.put('/:id', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const x = await buscar(c);
  const f = await campos(c, x.id);
  if (f.magnitud !== x.magnitud) {
    const usado = await c.env.DB.prepare(
      `SELECT 1 FROM instrumento_actuaciones WHERE instrumento_id = ?1
       UNION ALL SELECT 1 FROM lecturas WHERE instrumento_id = ?1
       UNION ALL SELECT 1 FROM orden_tareas WHERE instrumento_id = ?1
       UNION ALL SELECT 1 FROM control_medidas WHERE instrumento_id = ?1 LIMIT 1`,
    )
      .bind(x.id)
      .first();
    if (usado) fail(409, 'Ya tiene calibraciones o medidas: no se puede cambiar lo que mide');
  }
  const cambia = Object.entries(f).filter(([k, v]) => x[k as keyof Guardado] !== v);
  if (cambia.length)
    await c.env.DB.prepare(`UPDATE instrumentos SET ${cambia.map(([k]) => `${k} = ?`).join(', ')} WHERE id = ?`)
      .bind(...cambia.map(([, v]) => v), x.id)
      .run();
  await auditar(c, {
    ...{ accion: 'instrumentos.cambiar', modulo: 'mejora', objeto: `instrumento:${x.id}` },
    detalle: cambia.map(([k, v]) => `${k}: ${x[k as keyof Guardado]} → ${v}`).join('; '),
  }).run();
  return reply<'putInstrumentosById'>(c, { ok: true });
});

/** Dejarlo fuera de servicio, retirarlo o volver a usarlo. */
instrumentos.post('/:id/estado', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const x = await buscar(c);
  const b = await readOpBody<'postInstrumentosByIdEstado'>(c);
  const estado = oneOf(b.estado, ['en_uso', 'fuera_servicio', 'retirado'] as const, 'Estado');
  const motivo = text(b.motivo, 'el motivo', 300);
  await c.env.DB.prepare('UPDATE instrumentos SET estado = ?, estado_motivo = ? WHERE id = ?')
    .bind(estado, motivo, x.id)
    .run();
  await auditar(c, {
    ...{ accion: 'instrumentos.cambiar', modulo: 'mejora', objeto: `instrumento:${x.id}`, detalle: estado, motivo },
  }).run();
  return reply<'postInstrumentosByIdEstado'>(c, { ok: true });
});

/** Apuntar una calibración, una comprobación o un ajuste. Si llegó midiendo mal, lo medido con él queda por revisar. */
instrumentos.post('/:id/actuaciones', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const x = await buscar(c);
  if (x.estado === 'retirado') fail(409, 'Está retirado');
  const b = await readOpBody<'postInstrumentosByIdActuaciones'>(c);
  const tipo = oneOf(b.tipo, ['calibracion', 'verificacion', 'ajuste'] as const, 'Qué se ha hecho');
  const fecha = isoDate(b.fecha) ?? fail(400, 'Falta la fecha');
  if (fecha > hoy()) fail(400, 'Ese día todavía no ha llegado');
  const resultados = (b.resultados ?? []).map((p) => ({
    momento: oneOf(p.momento ?? 'antes', ['antes', 'despues'] as const, 'Momento'),
    referencia: optionalNumber(p.referencia, 'Referencia', -1e9, 1e9) ?? fail(400, 'Falta una referencia'),
    indicacion: optionalNumber(p.indicacion, 'Lo que marca', -1e9, 1e9) ?? fail(400, 'Falta lo que marca'),
    incertidumbre: optionalNumber(p.incertidumbre, 'Incertidumbre', 0, 1e9),
    factor_k: optionalNumber(p.factor_k, 'Factor k', 1, 10),
  }));
  if (resultados.length > 40) fail(400, 'Son demasiados puntos');
  const antes = resultados.filter((p) => p.momento === 'antes');
  const despues = resultados.filter((p) => p.momento === 'despues');
  let resultado_antes: Resultado | null = null;
  let resultado: Resultado | null = null;
  if (tipo === 'ajuste') {
    if (resultados.length) fail(400, 'Lo medido va en la calibración, no en el ajuste');
  } else {
    if (despues.length && !antes.length) fail(400, 'Apunta también cómo medía antes de ajustarlo');
    const declarado = b.resultado
      ? oneOf(b.resultado, ['conforme', 'no_conforme', 'indeterminado'] as const, 'Resultado')
      : null;
    resultado_antes =
      decidir(antes, x.error_maximo, x.regla) ?? declarado ?? fail(400, 'Falta lo medido o el resultado');
    resultado = decidir(despues, x.error_maximo, x.regla) ?? resultado_antes;
  }
  const patron_id = optionalId(b.patron_id, 'Patrón');
  if (patron_id !== null) {
    const p =
      patron_id === x.id
        ? null
        : await db
            .prepare(
              `SELECT codigo, estado, restriccion, error_maximo, regla FROM instrumentos
               WHERE id = ? AND organizacion_id = ? AND es_patron = 1`,
            )
            .bind(patron_id, org)
            .first<Guardado>();
    if (!p) fail(400, 'Ese patrón no existe');
    const a = aptitud({ ...p, estado: 'en_uso' }, await actuacionesVivas(db, org, patron_id), fecha);
    if (a.aptitud !== 'apto' && a.aptitud !== 'restringido')
      fail(400, `El patrón ${p.codigo} no valía ese día: ${a.motivo.toLowerCase()}`);
  }
  const proveedor_id = optionalId(b.proveedor_id, 'Laboratorio');
  await comprobarProveedor(db, proveedor_id);
  const certificado = optionalText(b.certificado, 120);
  if (tipo === 'calibracion' && proveedor_id !== null && !certificado) fail(400, 'Falta el número de certificado');
  if (tipo === 'calibracion' && proveedor_id === null && patron_id === null)
    fail(400, 'Si se calibra en casa, di con qué patrón');
  const f = {
    ...{ instrumento_id: x.id, tipo, fecha, proveedor_id, metodo: optionalText(b.metodo, 200) },
    ...{ condiciones: optionalText(b.condiciones, 200), patron_id, certificado },
    ...{ error_maximo: x.error_maximo, regla: x.regla, resultado_antes, resultado },
    vence: tipo === 'calibracion' && resultado === 'conforme' ? sumarMeses(fecha, x.cada_meses) : null,
    ...{ nota: optionalText(b.nota, 1000), usuario_id: u.id },
  };
  const r = await db
    .prepare(
      `INSERT INTO instrumento_actuaciones (${Object.keys(f).join(', ')}) VALUES (${Object.keys(f)
        .map(() => '?')
        .join(', ')})`,
    )
    .bind(...Object.values(f))
    .run();
  const id = r.meta.last_row_id;
  const mal = llegoMal({ tipo, resultado_antes });
  const desde = mal ? dudaDesde(await actuacionesVivas(db, org, x.id), { id, fecha }) : null;
  const res = await db.batch([
    ...resultados.map((p) =>
      db
        .prepare(
          `INSERT INTO instrumento_resultados (actuacion_id, momento, referencia, indicacion, incertidumbre, factor_k)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(id, p.momento, p.referencia, p.indicacion, p.incertidumbre, p.factor_k),
    ),
    ...(mal ? dudosasDe(db, { actuacion: id, instrumento: x.id, desde, hasta: fecha }) : []),
  ]);
  const dudosas = mal ? res.slice(resultados.length).reduce((n, r) => n + r.meta.changes, 0) : 0;
  if (mal)
    await db.batch(
      sentenciasNotificar(db, {
        ...{ para: 'preventivo.gestionar', organizacion: org, salvo: u.id, tipo: 'accion' },
        texto: `${x.codigo} medía mal${dudosas ? `: hay ${dudosas} ${dudosas === 1 ? 'medida' : 'medidas'} por revisar` : ''}`,
        enlace: `/instrumentos/${x.id}`,
      }),
    );
  await auditar(c, {
    ...{ accion: 'instrumentos.actuacion', modulo: 'mejora', objeto: `instrumento:${x.id}` },
    detalle: `${tipo} ${fecha}: ${resultado ?? 'sin resultado'}`,
  }).run();
  return reply<'postInstrumentosByIdActuaciones'>(c, { id, resultado, dudosas }, 201);
});

/** Deja en duda todo lo medido con el aparato en esos días: en los puntos de medida, en las órdenes y en los controles. */
function dudosasDe(
  db: D1Database,
  d: { actuacion: number; instrumento: number; desde: string | null; hasta: string },
): D1PreparedStatement[] {
  const de = (columna: string, tabla: string, dia: string, vale = '1 = 1') =>
    db
      .prepare(
        `INSERT OR IGNORE INTO instrumento_impactos (actuacion_id, ${columna})
         SELECT ?1, x.id FROM ${tabla} x
         WHERE x.instrumento_id = ?2 AND ${dia} <= ?3 AND (?4 IS NULL OR ${dia} >= ?4) AND ${vale}`,
      )
      .bind(d.actuacion, d.instrumento, d.hasta, d.desde);
  return [
    de('lectura_id', 'lecturas', 'x.fecha'),
    de('tarea_id', 'orden_tareas', 'date(x.hecho)', 'x.valor IS NOT NULL'),
    // Lo que ya se corrigió no cuenta: vale la medida que la sustituye.
    de(
      ...(['medida_id', 'control_medidas', 'date(x.creado)'] as const),
      'x.valor IS NOT NULL AND NOT EXISTS (SELECT 1 FROM control_medidas s WHERE s.sustituye_a = x.id)',
    ),
  ];
}

/** Una actuación mal apuntada no se borra: se anula con su motivo y deja de contar. */
instrumentos.post('/:id/actuaciones/:actuacion/anular', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const x = await buscar(c);
  const { motivo: m } = await readOpBody<'postInstrumentosByIdActuacionesByActuacionAnular'>(c);
  const motivo = text(m, 'el motivo', 300);
  const r = await c.env.DB.prepare(
    `UPDATE instrumento_actuaciones SET anulada = ?, anulada_motivo = ?
     WHERE id = ? AND instrumento_id = ? AND anulada IS NULL`,
  )
    .bind(nowStamp(), motivo, param(c, 'actuacion'), x.id)
    .run();
  if (!r.meta.changes) fail(404, 'No existe o ya está anulada');
  await auditar(c, {
    ...{
      accion: 'instrumentos.actuacion',
      modulo: 'mejora',
      objeto: `instrumento:${x.id}`,
      detalle: 'anulada',
      motivo,
    },
  }).run();
  return reply<'postInstrumentosByIdActuacionesByActuacionAnular'>(c, { ok: true });
});

/** Mirar una de las medidas en duda y decir si vale. */
instrumentos.put('/:id/impactos/:impacto', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const x = await buscar(c);
  const b = await readOpBody<'putInstrumentosByIdImpactosByImpacto'>(c);
  const u = c.get('user');
  const r = await c.env.DB.prepare(
    `UPDATE instrumento_impactos SET evaluacion = ?, nota = ?, usuario_id = ?, evaluada = ? WHERE id = ?
       AND actuacion_id IN (SELECT id FROM instrumento_actuaciones WHERE instrumento_id = ? AND anulada IS NULL)`,
  )
    .bind(
      oneOf(b.evaluacion, ['vale', 'repetir', 'no_vale'] as const, 'Qué se decide'),
      text(b.nota, 'por qué', 300),
      ...[u.id, nowStamp(), param(c, 'impacto'), x.id],
    )
    .run();
  if (!r.meta.changes) fail(404, 'Esa medida no está por revisar');
  return reply<'putInstrumentosByIdImpactosByImpacto'>(c, { ok: true });
});
