import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { param, text } from '../../../shared/http.ts';
import { comprobarEscritura, ocultar } from '../../restricciones/domain/reglas.ts';
import { limites } from '../../restricciones/infra/http.ts';
import { COLUMNAS_ACTIVO } from '../domain/reglas.ts';

/**
 * Fichas de máquina a medias. Las ve y las termina cualquiera que pueda cambiar máquinas, y no cuentan como máquinas
 * hasta que se dan de alta. Se monta en /api/activos/borradores.
 */
export const borradores = new Hono<AppEnv>();
const MAXIMO = 200;

type Valor = string | number | null;
type Datos = Record<string, Valor>;
type Fila = OpResponse<'getActivosBorradores'>[number];

/** Solo los campos de la ficha. Lo que valen se comprueba al darla de alta. */
function leerDatos(b: unknown): Datos {
  const x = b && typeof b === 'object' ? (b as Record<string, unknown>) : {};
  const datos: Datos = {};
  for (const k of COLUMNAS_ACTIVO) {
    const v = x[k];
    if (v === undefined || v === null || v === '') continue;
    if (typeof v !== 'number' && typeof v !== 'string') fail(400, 'Hay un dato que no se entiende');
    if (typeof v === 'string' && v.length > 4000) fail(400, 'Hay un texto demasiado largo');
    datos[k] = v;
  }
  return datos;
}
const nombreDe = (d: Datos) =>
  text([d.codigo, d.nombre].filter(Boolean).join(' · '), 'al menos el nombre o el código', 200);

const buscar = async (c: Context<AppEnv>) =>
  (await c.env.DB.prepare('SELECT id, datos, version FROM activo_borradores WHERE id = ? AND organizacion_id = ?')
    .bind(param(c, 'borrador'), orgDe(c.get('user')))
    .first<{ id: number; datos: string; version: number }>()) ??
  fail(404, 'Esa ficha a medias no existe: puede que ya se haya dado de alta');

borradores.get('/', async (c) => {
  requirePermiso(c, 'activos.editar');
  const u = c.get('user');
  const [{ results }, l] = await Promise.all([
    c.env.DB.prepare(
      `SELECT x.id, x.nombre, x.datos, x.cambiado, x.version, u.nombre AS quien FROM activo_borradores x
       LEFT JOIN usuarios u ON u.id = x.creado_por WHERE x.organizacion_id = ? ORDER BY x.cambiado DESC, x.id DESC`,
    )
      .bind(orgDe(u))
      .all<Omit<Fila, 'datos'> & { datos: string }>(),
    limites(c.env.DB, u, 'activos'),
  ]);
  return reply<'getActivosBorradores'>(
    c,
    results.map((x) => ({ ...x, datos: ocultar('activos', [JSON.parse(x.datos) as Datos], l)[0]! })),
  );
});

borradores.post('/', async (c) => {
  requirePermiso(c, 'activos.editar');
  const u = c.get('user');
  const db = c.env.DB;
  const b = await readOpBody<'postActivosBorradores'>(c);
  const datos = comprobarEscritura('activos', leerDatos(b.datos), null, await limites(db, u, 'activos'));
  const nuevo = await db
    .prepare(
      `INSERT INTO activo_borradores (organizacion_id, nombre, datos, creado_por) SELECT ?1, ?2, ?3, ?4
       WHERE (SELECT COUNT(*) FROM activo_borradores WHERE organizacion_id = ?1) < ${MAXIMO} RETURNING id`,
    )
    .bind(orgDe(u), nombreDe(datos), JSON.stringify(datos), u.id)
    .first<{ id: number }>();
  if (!nuevo) fail(409, `Ya hay ${MAXIMO} fichas a medias: termina o borra alguna`);
  return reply<'postActivosBorradores'>(c, { id: nuevo.id }, 201);
});

borradores.put('/:borrador', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const x = await buscar(c);
  const b = await readOpBody<'putActivosBorradoresByBorrador'>(c);
  const antes = JSON.parse(x.datos) as Datos;
  const l = await limites(db, c.get('user'), 'activos');
  const nuevos = leerDatos(b.datos);
  // Lo restringido va siempre en la comparación: si quien guarda no lo puede cambiar, se queda como estaba.
  for (const k of l.fijos) nuevos[k] ??= null;
  const datos = comprobarEscritura('activos', nuevos, antes, l);
  const r = await db
    .prepare(
      `UPDATE activo_borradores SET nombre = ?, datos = ?, cambiado = datetime('now'), version = version + 1
       WHERE id = ? AND version = ?`,
    )
    .bind(nombreDe(datos), JSON.stringify(datos), x.id, b.version ?? x.version)
    .run();
  if (!r.meta.changes) fail(409, 'Otra persona ha cambiado esta ficha mientras la editabas: ábrela otra vez');
  return reply<'putActivosBorradoresByBorrador'>(c, { ok: true });
});

borradores.delete('/:borrador', async (c) => {
  requirePermiso(c, 'activos.editar');
  const x = await buscar(c);
  await c.env.DB.prepare('DELETE FROM activo_borradores WHERE id = ?').bind(x.id).run();
  return reply<'deleteActivosBorradoresByBorrador'>(c, { ok: true });
});

/** Lo escrito en la ficha a medias de la que sale una máquina. */
export async function datosDeBorrador(db: D1Database, org: number, id: number): Promise<Datos> {
  const x = await db
    .prepare('SELECT datos FROM activo_borradores WHERE id = ? AND organizacion_id = ?')
    .bind(id, org)
    .first<{ datos: string }>();
  if (!x) fail(404, 'Esa ficha a medias no existe: puede que ya se haya dado de alta');
  return JSON.parse(x.datos) as Datos;
}
