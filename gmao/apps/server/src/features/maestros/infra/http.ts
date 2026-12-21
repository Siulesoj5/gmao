import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { requirePermiso } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { codigoMaestro, flag, oneOf, optionalText, text } from '../../../shared/http.ts';
import { consultaUsos, type Lista, LISTAS, NOMBRES_LISTAS } from '../domain/listas.ts';
import { repetido } from '../domain/normalizar.ts';

type Fila = OpResponse<'getMaestrosByLista'>['filas'][number];

/**
 * Tablas maestras sencillas: especialidades, familias de repuestos, magnitudes y las listas de la codificación de
 * averías. Cualquiera con sesión las lee (son los desplegables); solo el administrador las cambia.
 * Se monta en /api/maestros.
 */
export const maestros = new Hono<AppEnv>();

const lista = (c: { req: { param(k: string): string | undefined } }): Lista =>
  LISTAS[oneOf(c.req.param('lista'), NOMBRES_LISTAS, 'Tabla maestra')];

async function filas(db: D1Database, l: Lista): Promise<Fila[]> {
  const detalle = l.detalle ? l.detalle.columna : 'NULL';
  const usos = l.usos.map((u) => `(${u.replace('= ?', '= t.codigo')})`).join(' + ');
  const { results } = await db
    .prepare(`SELECT t.codigo, t.nombre, ${detalle} AS detalle, t.activo, ${usos} AS usos FROM ${l.tabla} t`)
    .all<Fila>();
  return results;
}

maestros.get('/:lista', async (c) => {
  const l = lista(c);
  return reply<'getMaestrosByLista'>(c, {
    nombre: l.nombre,
    detalle: l.detalle?.nombre ?? null,
    filas: await filas(c.env.DB, l),
  });
});

const detalleDe = (l: Lista, b: Record<string, unknown>): string | null =>
  l.detalle ? text(b.detalle, l.detalle.nombre.toLowerCase(), 60) : null;

maestros.post('/:lista', async (c) => {
  requirePermiso(c, 'catalogos.gestionar');
  const l = lista(c);
  const b = await readOpBody<'postMaestrosByLista'>(c);
  // Los códigos de especialidades y tipologías van en minúsculas (los usa el programa: «general», «externo»…).
  const minusculas = l.tabla === 'especialidades' || l.tabla === 'tipologias_usuario';
  const codigo = minusculas ? codigoMaestro(b.codigo).toLowerCase() : codigoMaestro(b.codigo);
  const nombre = text(b.nombre, 'el nombre', 120);
  const actuales = await filas(c.env.DB, l);
  if (actuales.some((f) => f.codigo.toLowerCase() === codigo.toLowerCase())) fail(409, `Ya existe el código ${codigo}`);
  const igual = repetido(nombre, actuales);
  if (igual) fail(409, `Ya existe «${igual.nombre}» con el código ${igual.codigo}`);
  const detalle = detalleDe(l, b);
  await c.env.DB.prepare(
    l.detalle
      ? `INSERT INTO ${l.tabla} (codigo, nombre, ${l.detalle.columna}) VALUES (?, ?, ?)`
      : `INSERT INTO ${l.tabla} (codigo, nombre) VALUES (?, ?)`,
  )
    .bind(...(l.detalle ? [codigo, nombre, detalle] : [codigo, nombre]))
    .run();
  return reply<'postMaestrosByLista'>(c, { ok: true }, 201);
});

/** El código no cambia (lo guardan las órdenes y las averías); el nombre, el dato de más y el estado, sí. */
maestros.put('/:lista/:codigo', async (c) => {
  requirePermiso(c, 'catalogos.gestionar');
  const l = lista(c);
  const codigo = c.req.param('codigo');
  const b = await readOpBody<'putMaestrosByListaByCodigo'>(c);
  const nombre = text(b.nombre, 'el nombre', 120);
  const igual = repetido(
    nombre,
    (await filas(c.env.DB, l)).filter((f) => f.codigo !== codigo),
  );
  if (igual) fail(409, `Ya existe «${igual.nombre}» con el código ${igual.codigo}`);
  const sets = ['nombre = ?', 'activo = ?', ...(l.detalle ? [`${l.detalle.columna} = ?`] : [])];
  const valores = [nombre, flag(b.activo, true), ...(l.detalle ? [detalleDe(l, b)] : [])];
  const r = await c.env.DB.prepare(`UPDATE ${l.tabla} SET ${sets.join(', ')} WHERE codigo = ?`)
    .bind(...valores, codigo)
    .run();
  if (!r.meta.changes) fail(404, 'Ese código no existe');
  return reply<'putMaestrosByListaByCodigo'>(c, { ok: true });
});

maestros.delete('/:lista/:codigo', async (c) => {
  requirePermiso(c, 'catalogos.gestionar');
  const l = lista(c);
  const codigo = c.req.param('codigo');
  const usos = await c.env.DB.prepare(consultaUsos(l))
    .bind(...l.usos.map(() => codigo))
    .first<{ n: number }>();
  if (usos!.n > 0) fail(409, `Ese código se usa ${usos!.n} veces: dalo de baja en lugar de borrarlo`);
  const r = await c.env.DB.prepare(`DELETE FROM ${l.tabla} WHERE codigo = ?`).bind(codigo).run();
  if (!r.meta.changes) fail(404, 'Ese código no existe');
  return reply<'deleteMaestrosByListaByCodigo'>(c, { ok: true });
});

/** Comprueba que una especialidad existe y está activa. '' (ninguna) siempre vale. */
export async function comprobarEspecialidad(db: D1Database, v: unknown): Promise<string> {
  const e = optionalText(v, 40);
  if (e && !(await db.prepare('SELECT 1 FROM especialidades WHERE codigo = ? AND activo = 1').bind(e).first())) {
    fail(400, 'Especialidad no válida');
  }
  return e;
}
