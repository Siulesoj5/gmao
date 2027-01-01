import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { ApiException, fail } from '../../../shared/errors.ts';
import {
  codigoMaestro,
  flag,
  nowStamp,
  oneOf,
  optionalId,
  optionalNumber,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { leerFilas, numeroCelda } from '../../importar/domain/filas.ts';
import { convertir, type UnidadConvertible } from '../../maestros/domain/gobierno.ts';
import { comprobarEspecialidad } from '../../maestros/infra/http.ts';
import { comprobarGama } from '../../ordenes/infra/crear.ts';
import { tarifaDe } from '../domain/coste.ts';
import { CLASES, haceCiclo, importeDe, precioCalculado } from '../domain/unidades.ts';
import { equipoTecnico } from './tarifas.ts';

/** El catálogo de unidades de obra, con sus versiones. Se monta en /api/costes. */
export const unidades = new Hono<AppEnv>();

type Ficha = OpResponse<'getCostesUnidadesById'>;
type Version = Ficha['versiones'][number];
type Recurso = Version['recursos'][number];
interface RecursoNuevo {
  clase: (typeof CLASES)[number];
  concepto: string;
  especialidad: string;
  repuesto_id: number | null;
  componente_id: number | null;
  cantidad: number;
  unidad: string;
  merma: number;
  precio: number | null;
}

/** Las horas de mano de obra van siempre en horas: las tarifas son por hora. */
const HORA = 'h';

const leerUnidades = async (db: D1Database): Promise<Map<string, UnidadConvertible>> => {
  const { results } = await db
    .prepare('SELECT codigo, simbolo, dimension, factor, desplazamiento FROM unidades')
    .all<UnidadConvertible>();
  return new Map(results.map((x) => [x.simbolo, x]));
};

/** Cuántas de `hasta` hay en una de `desde`. Entre magnitudes distintas, 409. */
function equivalencia(medidas: Map<string, UnidadConvertible>, desde: string, hasta: string): number {
  if (desde === hasta) return 1;
  const [a, b] = [medidas.get(desde), medidas.get(hasta)];
  if (!a || !b) fail(409, `No se sabe convertir «${desde}» en «${hasta}»`);
  return convertir(1, a, b);
}

const unidadDe = (medidas: Map<string, UnidadConvertible>, v: unknown): string => {
  const u = text(v, 'la unidad', 20);
  return medidas.has(u) ? u : fail(400, `La unidad «${u}» no está en los maestros`);
};

async function buscar(c: Context<AppEnv>) {
  const x = await c.env.DB.prepare(
    `SELECT x.id, x.codigo, x.nombre, x.unidad, x.alcance, x.gama_id, g.nombre AS gama, x.activo
     FROM unidades_obra x LEFT JOIN gamas g ON g.id = x.gama_id WHERE x.id = ? AND x.organizacion_id = ?`,
  )
    .bind(param(c), orgDe(c.get('user')))
    .first<Omit<Ficha, 'versiones' | 'usada_en' | 'activo'> & { activo: 0 | 1 }>();
  return x ?? fail(404, 'Esa unidad de obra no existe');
}

/** Las versiones de una unidad, con lo que lleva cada una. Un borrador se calcula con los precios de ahora. */
async function versionesDe(db: D1Database, org: number, id: number): Promise<Version[]> {
  const [{ results: versiones }, { results: recursos }, equipo, medidas] = await Promise.all([
    db
      .prepare(
        `SELECT v.id, v.version, v.estado, v.precio, v.precio_manual, v.motivo_precio, v.motivo, v.creado,
           p.nombre AS creado_por, v.aprobado, q.nombre AS aprobado_por FROM unidad_obra_versiones v
         LEFT JOIN usuarios p ON p.id = v.creado_por LEFT JOIN usuarios q ON q.id = v.aprobado_por
         WHERE v.unidad_id = ? ORDER BY v.version DESC`,
      )
      .bind(id)
      .all<Omit<Version, 'recursos' | 'calculado'>>(),
    db
      .prepare(
        `SELECT r.version_id, r.clase, r.concepto, r.especialidad, r.repuesto_id, r.componente_id, r.cantidad, r.unidad,
           r.merma, r.precio, t.codigo AS repuesto, t.descripcion AS repuesto_nombre, t.unidad AS repuesto_unidad,
           t.precio AS repuesto_precio, k.codigo AS componente, k.nombre AS componente_nombre,
           (SELECT w.precio FROM unidad_obra_versiones w WHERE w.unidad_id = k.id AND w.estado = 'vigente') AS componente_precio
         FROM unidad_obra_recursos r JOIN unidad_obra_versiones v ON v.id = r.version_id
         LEFT JOIN repuestos t ON t.id = r.repuesto_id LEFT JOIN unidades_obra k ON k.id = r.componente_id
         WHERE v.unidad_id = ? ORDER BY r.version_id, r.posicion`,
      )
      .bind(id)
      .all<
        RecursoNuevo & {
          version_id: number;
          repuesto: string | null;
          repuesto_nombre: string | null;
          repuesto_unidad: string | null;
          repuesto_precio: number | null;
          componente: string | null;
          componente_nombre: string | null;
          componente_precio: number | null;
        }
      >(),
    equipoTecnico(db, org),
    leerUnidades(db),
  ]);
  const conTarifa = equipo.filter((x) => x.coste_hora > 0);
  const precioDeAhora = (r: (typeof recursos)[number]): number | null => {
    if (r.clase === 'mano_obra') return tarifaDe(conTarifa, r.especialidad);
    if (r.clase === 'unidad') return r.componente_precio;
    if (r.repuesto_id === null) return r.precio;
    // Un repuesto sin precio no es gratis: no se sabe lo que cuesta.
    return r.repuesto_precio ? r.repuesto_precio * equivalencia(medidas, r.unidad, r.repuesto_unidad!) : null;
  };
  return versiones.map((v) => {
    const suyos = recursos
      .filter((r) => r.version_id === v.id)
      .map((r): Recurso => {
        const precio = v.estado === 'borrador' ? precioDeAhora(r) : r.precio;
        return {
          ...{ clase: r.clase, concepto: r.concepto, especialidad: r.especialidad, repuesto_id: r.repuesto_id },
          ...{ repuesto: r.repuesto && `${r.repuesto} · ${r.repuesto_nombre}`, componente_id: r.componente_id },
          ...{ componente: r.componente && `${r.componente} · ${r.componente_nombre}`, cantidad: r.cantidad },
          ...{ unidad: r.unidad, merma: r.merma, precio, importe: importeDe({ ...r, precio }) },
        };
      });
    const calculado = precioCalculado(suyos);
    return { ...v, recursos: suyos, calculado, precio: v.precio ?? v.precio_manual ?? calculado };
  });
}

/** Comprueba lo que se manda de una versión: qué lleva, con unidades que se puedan convertir, y su precio a mano. */
async function leerVersion(c: Context<AppEnv>, b: Record<string, unknown>, unidad: number | null) {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const lista = Array.isArray(b.recursos) ? (b.recursos as Record<string, unknown>[]) : [];
  if (lista.length > 100) fail(400, 'Como mucho, 100 recursos');
  const medidas = await leerUnidades(db);
  const ids = (k: string) => JSON.stringify(lista.map((r) => Number(r[k]) || 0));
  const [{ results: repuestos }, { results: componentes }, { results: lineas }] = await Promise.all([
    db
      .prepare('SELECT id, codigo, unidad FROM repuestos WHERE id IN (SELECT value FROM json_each(?))')
      .bind(ids('repuesto_id'))
      .all<{ id: number; codigo: string; unidad: string }>(),
    db
      .prepare(
        `SELECT x.id, x.codigo, x.unidad FROM unidades_obra x
         WHERE x.organizacion_id = ? AND x.id IN (SELECT value FROM json_each(?))`,
      )
      .bind(org, ids('componente_id'))
      .all<{ id: number; codigo: string; unidad: string }>(),
    db
      .prepare(
        `SELECT v.unidad_id, r.componente_id FROM unidades_obra x JOIN unidad_obra_versiones v ON v.unidad_id = x.id
         JOIN unidad_obra_recursos r ON r.version_id = v.id
         WHERE x.organizacion_id = ? AND v.estado <> 'sustituida' AND r.componente_id IS NOT NULL`,
      )
      .bind(org)
      .all<{ unidad_id: number; componente_id: number }>(),
  ]);
  const recursos: RecursoNuevo[] = [];
  for (const r of lista) {
    const clase = oneOf(r.clase, CLASES, 'Qué es');
    const cantidad = optionalNumber(r.cantidad, 'Cantidad', 0.000001, 1_000_000) ?? fail(400, 'Falta una cantidad');
    const x: RecursoNuevo = {
      ...{ clase, cantidad, concepto: optionalText(r.concepto, 200), especialidad: '', repuesto_id: null },
      ...{ componente_id: null, merma: optionalNumber(r.merma, 'Merma', 0, 1000) ?? 0, precio: null, unidad: HORA },
    };
    if (clase === 'mano_obra') x.especialidad = await comprobarEspecialidad(db, r.especialidad);
    else if (clase === 'unidad') {
      const k = componentes.find((k) => k.id === Number(r.componente_id)) ?? fail(400, 'Elige la unidad de obra');
      [x.componente_id, x.unidad] = [k.id, k.unidad];
    } else {
      x.unidad = unidadDe(medidas, r.unidad);
      x.repuesto_id = clase === 'material' ? optionalId(r.repuesto_id, 'Repuesto') : null;
      if (x.repuesto_id) {
        const t = repuestos.find((t) => t.id === x.repuesto_id) ?? fail(400, 'Ese repuesto no existe');
        equivalencia(medidas, x.unidad, t.unidad);
      } else {
        x.concepto = text(r.concepto, 'qué es cada cosa', 200);
        x.precio = optionalNumber(r.precio, 'Precio', 0, 10_000_000);
      }
    }
    recursos.push(x);
  }
  if (unidad !== null) {
    const lleva = new Map<number, number[]>();
    for (const l of lineas) lleva.set(l.unidad_id, [...(lleva.get(l.unidad_id) ?? []), l.componente_id]);
    const malo = componentes.find((k) => haceCiclo(unidad, [k.id], lleva));
    if (malo) fail(409, `«${malo.codigo}» ya lleva esta unidad dentro: no puede ir una dentro de la otra`);
  }
  const precio_manual = optionalNumber(b.precio_manual, 'Precio', 0, 10_000_000);
  const motivo_precio = precio_manual === null ? '' : text(b.motivo_precio, 'por qué se pone el precio a mano', 300);
  if (!recursos.length && precio_manual === null) fail(400, 'Apunta lo que lleva o pon un precio a mano');
  return { recursos, precio_manual, motivo_precio, motivo: optionalText(b.motivo, 300) };
}

type VersionNueva = Awaited<ReturnType<typeof leerVersion>>;

/** Pone ese borrador en la unidad, en lugar del que hubiera. `id` nulo: la última creada. */
function sentenciasBorrador(
  db: D1Database,
  id: number | null,
  v: VersionNueva,
  usuario: number,
): D1PreparedStatement[] {
  const ID = 'COALESCE(?1, (SELECT MAX(id) FROM unidades_obra))';
  return [
    db.prepare(`DELETE FROM unidad_obra_versiones WHERE estado = 'borrador' AND unidad_id = ${ID}`).bind(id),
    db
      .prepare(
        `INSERT INTO unidad_obra_versiones (unidad_id, version, precio_manual, motivo_precio, motivo, creado_por)
         SELECT ${ID}, COALESCE((SELECT MAX(version) FROM unidad_obra_versiones WHERE unidad_id = ${ID}), 0) + 1, ?2, ?3, ?4, ?5`,
      )
      .bind(id, v.precio_manual, v.motivo_precio, v.motivo, usuario),
    db
      .prepare(
        `INSERT INTO unidad_obra_recursos (version_id, posicion, clase, concepto, especialidad, repuesto_id, componente_id,
           cantidad, unidad, merma, precio)
         SELECT (SELECT MAX(id) FROM unidad_obra_versiones), j.key, j.value ->> 'clase', j.value ->> 'concepto',
           j.value ->> 'especialidad', j.value ->> 'repuesto_id', j.value ->> 'componente_id', j.value ->> 'cantidad',
           j.value ->> 'unidad', j.value ->> 'merma', j.value ->> 'precio' FROM json_each(?) j`,
      )
      .bind(JSON.stringify(v.recursos)),
  ];
}

const sentenciaCrear = (
  db: D1Database,
  org: number,
  usuario: number,
  x: { codigo: string; nombre: string; unidad: string; alcance: string; gama_id: number | null },
) =>
  db
    .prepare(
      `INSERT INTO unidades_obra (organizacion_id, codigo, nombre, unidad, alcance, gama_id, creado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(org, x.codigo, x.nombre, x.unidad, x.alcance, x.gama_id, usuario);

const libre = async (db: D1Database, org: number, codigo: string): Promise<void> => {
  if (
    await db.prepare('SELECT 1 FROM unidades_obra WHERE organizacion_id = ? AND codigo = ?').bind(org, codigo).first()
  )
    fail(409, `Ya hay una unidad de obra «${codigo}»`);
};
const ultimaCreada = async (db: D1Database, org: number, codigo: string): Promise<number> =>
  (await db
    .prepare('SELECT id FROM unidades_obra WHERE organizacion_id = ? AND codigo = ?')
    .bind(org, codigo)
    .first<number>('id'))!;

unidades.get('/unidades', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT x.id, x.codigo, x.nombre, x.unidad, x.alcance, x.activo, v.version, v.precio, v.aprobado,
       EXISTS (SELECT 1 FROM unidad_obra_versiones b WHERE b.unidad_id = x.id AND b.estado = 'borrador') AS borrador
     FROM unidades_obra x LEFT JOIN unidad_obra_versiones v ON v.unidad_id = x.id AND v.estado = 'vigente'
     WHERE x.organizacion_id = ? ORDER BY x.codigo`,
  )
    .bind(orgDe(c.get('user')))
    .all<Omit<OpResponse<'getCostesUnidades'>[number], 'activo' | 'borrador'> & { activo: number; borrador: number }>();
  return reply<'getCostesUnidades'>(
    c,
    results.map((x) => ({ ...x, activo: Boolean(x.activo), borrador: Boolean(x.borrador) })),
  );
});

unidades.post('/unidades', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postCostesUnidades'>(c);
  const codigo = codigoMaestro(b.codigo);
  const nombre = text(b.nombre, 'el nombre', 160);
  const unidad = unidadDe(await leerUnidades(db), b.unidad);
  const gama_id = optionalId(b.gama_id, 'Gama');
  await comprobarGama(db, gama_id, null);
  const v = await leerVersion(c, b, null);
  await libre(db, org, codigo);
  await db.batch([
    sentenciaCrear(db, org, u.id, { codigo, nombre, unidad, alcance: optionalText(b.alcance, 2000), gama_id }),
    ...sentenciasBorrador(db, null, v, u.id),
  ]);
  return reply<'postCostesUnidades'>(c, { id: await ultimaCreada(db, org, codigo) }, 201);
});

/** Trae un catálogo de una hoja. Con `validar` solo mira, sin guardar. Las que ya están no se tocan. */
unidades.post('/unidades/importar', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postCostesUnidadesImportar'>(c);
  const filas = leerFilas(b.filas);
  if (filas.length > 200) fail(400, 'Como mucho, 200 filas de una vez');
  const medidas = await leerUnidades(db);
  const { results } = await db
    .prepare('SELECT codigo FROM unidades_obra WHERE organizacion_id = ?')
    .bind(org)
    .all<{ codigo: string }>();
  const hay = new Set(results.map((x) => x.codigo.toUpperCase()));
  const vistas = new Set<string>();
  const nuevas: { codigo: string; nombre: string; unidad: string; alcance: string; precio: number }[] = [];
  const errores: { fila: number; error: string }[] = [];
  let repetidas = 0;
  for (const [i, f] of filas.entries()) {
    try {
      const codigo = codigoMaestro(typeof f.codigo === 'number' ? String(f.codigo) : f.codigo);
      if (vistas.has(codigo)) fail(400, `«${codigo}» está dos veces en la hoja`);
      vistas.add(codigo);
      if (hay.has(codigo)) {
        repetidas++;
        continue;
      }
      const precio = optionalNumber(numeroCelda(f.precio), 'Precio', 0, 10_000_000) ?? fail(400, 'Falta el precio');
      const simbolo = typeof f.unidad === 'string' ? f.unidad.trim() : '';
      const escrita = medidas.has(simbolo) ? simbolo : [...medidas.keys()].find((m) => m === simbolo.toLowerCase());
      nuevas.push({
        ...{ codigo, nombre: text(f.nombre, 'el nombre', 160), unidad: unidadDe(medidas, escrita ?? simbolo), precio },
        alcance: optionalText(f.alcance, 2000),
      });
    } catch (e) {
      if (!(e instanceof ApiException)) throw e;
      // La fila 1 es la de los títulos.
      errores.push({ fila: i + 2, error: e.message });
    }
  }
  if (!b.validar && !errores.length && nuevas.length) {
    const datos = JSON.stringify(nuevas);
    await db.batch([
      db
        .prepare(
          `INSERT INTO unidades_obra (organizacion_id, codigo, nombre, unidad, alcance, creado_por)
           SELECT ?, j.value ->> 'codigo', j.value ->> 'nombre', j.value ->> 'unidad', j.value ->> 'alcance', ?
           FROM json_each(?) j`,
        )
        .bind(org, u.id, datos),
      db
        .prepare(
          `INSERT INTO unidad_obra_versiones (unidad_id, version, precio_manual, motivo_precio, creado_por)
           SELECT x.id, 1, j.value ->> 'precio', 'Viene de una hoja', ? FROM json_each(?) j
           JOIN unidades_obra x ON x.organizacion_id = ? AND x.codigo = j.value ->> 'codigo'`,
        )
        .bind(u.id, datos, org),
      auditar(c, {
        ...{ organizacion_id: org, accion: 'costes.importar_unidades', modulo: 'costes', objeto: 'unidades' },
        detalle: `${nuevas.length} unidades de obra`,
      }),
    ]);
  }
  return reply<'postCostesUnidadesImportar'>(c, { nuevas: nuevas.length, repetidas, errores });
});

unidades.get('/unidades/:id', async (c) => {
  const db = c.env.DB;
  const x = await buscar(c);
  const [versiones, { results: usada_en }] = await Promise.all([
    versionesDe(db, orgDe(c.get('user')), x.id),
    db
      .prepare(
        `SELECT DISTINCT k.id, k.codigo, k.nombre FROM unidad_obra_recursos r
         JOIN unidad_obra_versiones v ON v.id = r.version_id JOIN unidades_obra k ON k.id = v.unidad_id
         WHERE r.componente_id = ? AND v.estado <> 'sustituida' ORDER BY k.codigo`,
      )
      .bind(x.id)
      .all<{ id: number; codigo: string; nombre: string }>(),
  ]);
  return reply<'getCostesUnidadesById'>(c, { ...x, activo: Boolean(x.activo), versiones, usada_en });
});

unidades.put('/unidades/:id', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const x = await buscar(c);
  const b = await readOpBody<'putCostesUnidadesById'>(c);
  const gama_id = optionalId(b.gama_id, 'Gama');
  await comprobarGama(db, gama_id, x.gama_id);
  await db
    .prepare('UPDATE unidades_obra SET nombre = ?, alcance = ?, gama_id = ?, activo = ? WHERE id = ?')
    .bind(text(b.nombre, 'el nombre', 160), optionalText(b.alcance, 2000), gama_id, flag(b.activo, true), x.id)
    .run();
  return reply<'putCostesUnidadesById'>(c, { ok: true });
});

/** Escribe la versión siguiente, en lugar del borrador que hubiera. La vigente no cambia hasta que se apruebe. */
unidades.put('/unidades/:id/borrador', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const x = await buscar(c);
  const v = await leerVersion(c, await readOpBody<'putCostesUnidadesByIdBorrador'>(c), x.id);
  const aprobada = await db
    .prepare("SELECT 1 FROM unidad_obra_versiones WHERE unidad_id = ? AND estado = 'vigente'")
    .bind(x.id)
    .first();
  if (aprobada && !v.motivo) fail(400, 'Di por qué se cambia');
  await db.batch(sentenciasBorrador(db, x.id, v, c.get('user').id));
  return reply<'putCostesUnidadesByIdBorrador'>(c, { ok: true });
});

/** Aprueba el borrador: sus precios se apuntan y ya no cambian, aunque luego suba la tarifa o el repuesto. */
unidades.post('/unidades/:id/aprobar', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const x = await buscar(c);
  const v =
    (await versionesDe(db, org, x.id)).find((w) => w.estado === 'borrador') ??
    fail(409, 'No hay nada que aprobar: escribe antes los cambios');
  const precio = v.precio ?? fail(409, 'Falta el precio de algo que lleva: ponlo, o pon a mano el de la unidad');
  await db.batch([
    exigir(db, "(SELECT estado FROM unidad_obra_versiones WHERE id = ?) = 'borrador'", v.id),
    db
      .prepare("UPDATE unidad_obra_versiones SET estado = 'sustituida' WHERE unidad_id = ? AND estado = 'vigente'")
      .bind(x.id),
    db
      .prepare(
        "UPDATE unidad_obra_versiones SET estado = 'vigente', precio = ?, aprobado = ?, aprobado_por = ? WHERE id = ?",
      )
      .bind(precio, nowStamp(), u.id, v.id),
    db
      .prepare(
        `UPDATE unidad_obra_recursos SET precio = (SELECT j.value FROM json_each(?) j WHERE j.key = posicion)
         WHERE version_id = ?`,
      )
      .bind(JSON.stringify(v.recursos.map((r) => r.precio)), v.id),
    auditar(c, {
      ...{ organizacion_id: org, accion: 'costes.aprobar_unidad', modulo: 'costes', objeto: `unidad_obra:${x.id}` },
      ...{ detalle: `${x.codigo}, versión ${v.version}: ${precio} €/${x.unidad}`, motivo: v.motivo || v.motivo_precio },
    }),
  ]);
  return reply<'postCostesUnidadesByIdAprobar'>(c, { version: v.version, precio });
});

/** Otra unidad igual con otro código, en borrador. */
unidades.post('/unidades/:id/copiar', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const x = await buscar(c);
  const b = await readOpBody<'postCostesUnidadesByIdCopiar'>(c);
  const codigo = codigoMaestro(b.codigo);
  await libre(db, org, codigo);
  const [v] = await versionesDe(db, org, x.id);
  await db.batch([
    sentenciaCrear(db, org, u.id, { ...x, codigo, nombre: text(b.nombre, 'el nombre', 160) }),
    ...sentenciasBorrador(
      db,
      null,
      {
        ...{ precio_manual: v!.precio_manual, motivo_precio: v!.motivo_precio, motivo: '' },
        recursos: v!.recursos.map((r) => ({
          ...r,
          precio: r.clase === 'mano_obra' || r.repuesto_id || r.componente_id ? null : r.precio,
        })),
      },
      u.id,
    ),
  ]);
  return reply<'postCostesUnidadesByIdCopiar'>(c, { id: await ultimaCreada(db, org, codigo) }, 201);
});
