import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { codigoMaestro, flag, oneOf, optionalNumber, optionalText, simbolo, text } from '../../../shared/http.ts';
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
    .prepare(
      `SELECT t.codigo, t.nombre, ${detalle} AS detalle, ${l.numero?.columna ?? 'NULL'} AS numero, t.activo, ${usos} AS usos FROM ${l.tabla} t`,
    )
    .all<Fila>();
  return results;
}

maestros.get('/:lista', async (c) => {
  const l = lista(c);
  return reply<'getMaestrosByLista'>(c, {
    nombre: l.nombre,
    detalle: l.detalle?.nombre ?? null,
    numero: l.numero?.nombre ?? null,
    filas: await filas(c.env.DB, l),
  });
});

const detalleDe = (l: Lista, b: Record<string, unknown>): string | null =>
  !l.detalle
    ? null
    : l.detalle.opcional
      ? optionalText(b.detalle, 60)
      : simbolo(b.detalle, l.detalle.nombre.toLowerCase(), 60);

/** Las columnas de más de la tabla (el dato y el número) con lo que llega para ellas. */
function extras(l: Lista, b: Record<string, unknown>, detalle: string | null): [string, string | number | null][] {
  const out: [string, string | number | null][] = [];
  if (l.detalle) out.push([l.detalle.columna, detalle]);
  // Si no llega el número, no se toca: quien solo cambia el nombre no lo borra.
  if (l.numero && b.numero !== undefined) {
    const n = optionalNumber(b.numero, l.numero.nombre, l.numero.min, l.numero.max);
    if (n !== null && !Number.isInteger(n)) fail(400, `${l.numero.nombre}: tiene que ser un número entero`);
    out.push([l.numero.columna, n]);
  }
  return out;
}

/** Dos unidades no comparten símbolo (con sus mayúsculas: «m» y «M» no son lo mismo). */
function simboloLibre(l: Lista, detalle: string | null, otras: readonly Fila[]): void {
  if (l.tabla !== 'unidades') return;
  const igual = otras.find((f) => f.detalle === detalle);
  if (igual) fail(409, `El símbolo «${detalle}» ya es de «${igual.nombre}»`);
}

/** Queda en la auditoría quién añade, cambia o borra un código, y qué cambia. */
const apunte = (c: Context<AppEnv>, l: Lista, que: 'alta' | 'cambio' | 'borrado', codigo: string, detalle = '') =>
  auditar(c, { accion: `maestros.${que}`, objeto: `${l.tabla}:${codigo}`, detalle: `${l.nombre}. ${detalle}`.trim() });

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
  const x = extras(l, b, detalle);
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO ${l.tabla} (codigo, nombre${x.map(([k]) => `, ${k}`).join('')})
       VALUES (?, ?${', ?'.repeat(x.length)})`,
    ).bind(codigo, nombre, ...x.map(([, v]) => v)),
    apunte(c, l, 'alta', codigo, nombre),
  ]);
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
  const activo = flag(b.activo, true);
  if (!actual) fail(404, 'Ese código no existe');
  if (!activo && l.fijos?.includes(codigo))
    fail(409, 'El programa usa este código: se le puede cambiar el nombre, pero no darlo de baja');
  const x = extras(l, b, detalle);
  const cambios = [
    ...(nombre !== actual.nombre ? [`nombre: ${actual.nombre} → ${nombre}`] : []),
    ...(l.detalle && detalle !== actual.detalle
      ? [`${l.detalle.nombre.toLowerCase()}: ${actual.detalle || '—'} → ${detalle || '—'}`]
      : []),
    ...(l.numero && b.numero !== undefined && x.at(-1)![1] !== actual.numero
      ? [`${l.numero.nombre.toLowerCase()}: ${actual.numero ?? '—'} → ${x.at(-1)![1] ?? '—'}`]
      : []),
    ...(activo !== actual.activo ? [activo ? 'vuelve a estar en uso' : 'dado de baja'] : []),
  ];
  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE ${l.tabla} SET nombre = ?, activo = ?${x.map(([k]) => `, ${k} = ?`).join('')} WHERE codigo = ?`,
    ).bind(nombre, activo, ...x.map(([, v]) => v), codigo),
    ...(cambios.length ? [apunte(c, l, 'cambio', codigo, cambios.join('; '))] : []),
  ]);
  return reply<'putMaestrosByListaByCodigo'>(c, { ok: true });
});

maestros.delete('/:lista/:codigo', async (c) => {
  requirePermiso(c, 'catalogos.gestionar');
  const l = lista(c);
  const codigo = c.req.param('codigo');
  if (l.fijos?.includes(codigo)) fail(409, 'El programa usa este código y no se puede borrar');
  const usos = await c.env.DB.prepare(consultaUsos(l))
    .bind(...l.usos.map(() => codigo))
    .first<{ n: number }>();
  if (usos!.n > 0) fail(409, `Ese código se usa ${usos!.n} veces: dalo de baja en lugar de borrarlo`);
  const r = await c.env.DB.prepare(`DELETE FROM ${l.tabla} WHERE codigo = ?`).bind(codigo).run();
  if (!r.meta.changes) fail(404, 'Ese código no existe');
  await apunte(c, l, 'borrado', codigo).run();
  return reply<'deleteMaestrosByListaByCodigo'>(c, { ok: true });
});

/**
 * Comprueba que una especialidad existe y está activa. '' (ninguna) siempre vale, y también la que ya tenía el
 * registro (`actual`) aunque se haya dado de baja: si no, no se podría guardar ningún otro cambio.
 */
export async function comprobarEspecialidad(db: D1Database, v: unknown, actual?: string | null): Promise<string> {
  const e = optionalText(v, 40);
  if (
    e &&
    e !== actual &&
    !(await db.prepare('SELECT 1 FROM especialidades WHERE codigo = ? AND activo = 1').bind(e).first())
  ) {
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
  return elegirUnidad(await leerUnidades(db), u);
}

export type Unidad = { codigo: string; nombre: string; simbolo: string };

/** Las unidades activas, para comprobar muchas filas con una sola consulta (ver `elegirUnidad`). */
export async function leerUnidades(db: D1Database): Promise<Unidad[]> {
  const { results } = await db
    .prepare('SELECT codigo, nombre, simbolo FROM unidades WHERE activo = 1')
    .all<Unidad>();
  return results;
}

/** Lo mismo que `unidadDeLista`, con las unidades ya leídas. */
export function elegirUnidad(unidades: readonly Unidad[], v: unknown, actuales: readonly string[] = []): string {
  const u = optionalText(v, 20);
  if (!u || actuales.includes(u)) return u;
  const n = u.toLowerCase();
  const fila =
    unidades.find((r) => r.simbolo === u) ??
    unidades.find((r) => [r.simbolo, r.codigo, r.nombre].some((x) => x.toLowerCase() === n));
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
