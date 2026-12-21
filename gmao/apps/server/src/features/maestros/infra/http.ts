import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { requirePermiso } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { codigoMaestro, flag, oneOf, optionalText, simbolo, text } from '../../../shared/http.ts';
import { consultaUsos, type Lista, LISTAS, NOMBRES_LISTAS } from '../domain/listas.ts';
import { normalizar, repetido } from '../domain/normalizar.ts';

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
  !l.detalle
    ? null
    : l.detalle.opcional
      ? optionalText(b.detalle, 60)
      : simbolo(b.detalle, l.detalle.nombre.toLowerCase(), 60);

/** Dos unidades no comparten símbolo (con sus mayúsculas: «m» y «M» no son lo mismo). */
function simboloLibre(l: Lista, detalle: string | null, otras: readonly Fila[]): void {
  if (l.tabla !== 'unidades') return;
  const igual = otras.find((f) => f.detalle === detalle);
  if (igual) fail(409, `El símbolo «${detalle}» ya es de «${igual.nombre}»`);
}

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
  simboloLibre(l, detalle, actuales);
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
  const todas = await filas(c.env.DB, l);
  const otras = todas.filter((f) => f.codigo !== codigo);
  const igual = repetido(nombre, otras);
  if (igual) fail(409, `Ya existe «${igual.nombre}» con el código ${igual.codigo}`);
  const detalle = detalleDe(l, b);
  simboloLibre(l, detalle, otras);
  // Los repuestos guardan el símbolo de la unidad y las máquinas el nombre del EPI: si se usan, no se cambian.
  const actual = todas.find((f) => f.codigo === codigo);
  if (actual?.usos && l.tabla === 'unidades' && detalle !== actual.detalle)
    fail(409, `El símbolo «${actual.detalle}» ya se usa y no se puede cambiar: añade otra unidad`);
  if (actual?.usos && l.tabla === 'epis' && nombre !== actual.nombre)
    fail(409, `«${actual.nombre}» ya se usa y no se puede cambiar de nombre: añade otro EPI y da este de baja`);
  const sets = ['nombre = ?', 'activo = ?', ...(l.detalle ? [`${l.detalle.columna} = ?`] : [])];
  const valores = [nombre, flag(b.activo, true), ...(l.detalle ? [detalle] : [])];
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

/**
 * El símbolo de una unidad de la tabla maestra. Admite que llegue escrita de otra forma («UD», «Unidad»), como en las
 * hojas de cálculo. `actuales` son las que ya tenía el registro: se respetan aunque no estén
 * en la lista.
 */
export async function unidadDeLista(db: D1Database, v: unknown, actuales: readonly string[] = []): Promise<string> {
  const u = optionalText(v, 20);
  if (!u || actuales.includes(u)) return u;
  const { results } = await db
    .prepare('SELECT codigo, nombre, simbolo FROM unidades WHERE activo = 1')
    .all<{ codigo: string; nombre: string; simbolo: string }>();
  const n = u.toLowerCase();
  const fila =
    results.find((r) => r.simbolo === u) ??
    results.find((r) => [r.simbolo, r.codigo, r.nombre].some((x) => x.toLowerCase() === n));
  return fila?.simbolo ?? fail(400, `La unidad «${u}» no está en la tabla de unidades`);
}

/** Los EPI de una máquina: nombres de la tabla maestra separados por comas. Los que ya tenía (`actual`) se respetan. */
export async function episDeLista(db: D1Database, v: unknown, actual: string): Promise<string> {
  const partes = (t: string) =>
    t
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
  const pedidos = partes(optionalText(v, 1000));
  if (!pedidos.length) return '';
  const { results } = await db.prepare('SELECT nombre FROM epis WHERE activo = 1').all<{ nombre: string }>();
  const validos = [...results.map((r) => r.nombre), ...partes(actual)];
  const nombres = pedidos.map(
    (p) =>
      validos.find((x) => normalizar(x) === normalizar(p)) ??
      fail(400, `«${p}» no está en la tabla de equipos de protección`),
  );
  return [...new Set(nombres)].join(', ');
}
