import type { Context } from 'hono';
import { fail } from './errors.ts';

/** Lee el cuerpo JSON de la petición. Si no es JSON válido, responde 400. */
export async function readBody<T = Record<string, unknown>>(c: Context): Promise<Partial<T>> {
  try {
    const value: unknown = await c.req.json();
    if (value && typeof value === 'object' && !Array.isArray(value)) return value as Partial<T>;
  } catch {
    // Cae al error de abajo.
  }
  return fail(400, 'Datos no válidos');
}

/** Un texto obligatorio, sin espacios a los lados y cortado a `max` caracteres. `field` va en el mensaje de error. */
export function text(value: unknown, field: string, max = 200): string {
  if (typeof value !== 'string' || !value.trim()) fail(400, `Falta ${field}`);
  if (!/[\p{L}\p{N}]/u.test(value)) fail(400, `Revisa ${field}: solo tiene signos`);
  return value.trim().slice(0, max);
}

/** Un símbolo obligatorio («€», «%», «mm/s»): como un texto, pero puede ser solo un signo. */
export function simbolo(value: unknown, field: string, max = 60): string {
  if (typeof value !== 'string' || !value.trim()) fail(400, `Falta ${field}`);
  return value.trim().slice(0, max);
}

/**
 * Un teléfono opcional: cifras (entre 6 y 15, UIT-T E.164), con +, espacios, paréntesis, puntos, guiones y extensión.
 * También vale solo la extensión interna («Ext. 2011»).
 */
export function optionalPhone(value: unknown, field = 'El teléfono'): string {
  const t = optionalText(value, 40);
  if (!t || /^ext\.?\s*\d{1,6}$/i.test(t)) return t;
  const [numero = '', ...extension] = t.split(/\s*(?:ext\.?|x)\s*/i);
  const cifras = numero.replace(/\D/g, '').length;
  const bien =
    /^\+?[\d\s().\-/]+$/.test(numero) &&
    cifras >= 6 &&
    cifras <= 15 &&
    extension.length <= 1 &&
    extension.every((e) => /^\d{1,6}$/.test(e));
  return bien ? t : fail(400, `${field} no es válido: escribe solo el número, por ejemplo 961 234 567`);
}

/** Un email opcional: vacío, ''; mal escrito, 400. */
export function optionalEmail(value: unknown, max: number, field = 'El email'): string {
  const e = optionalText(value, max);
  if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) fail(400, `${field} no es válido`);
  return e;
}

/** Un texto opcional: lo que no sea texto se queda en ''. */
export function optionalText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

const es = (n: number): string => n.toLocaleString('es-ES');

/** Un número opcional dentro de [min, max]. Vacío: null. Fuera de rango o no numérico: 400. */
export function optionalNumber(value: unknown, field: string, min: number, max: number): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' || (typeof value === 'string' && value.trim()) ? Number(value) : NaN;
  if (!Number.isFinite(n)) fail(400, `${field}: no es un número válido`);
  if (n < min) fail(400, min === 0 ? `${field}: no puede ser negativo` : `${field}: tiene que ser ${es(min)} o más`);
  if (n > max) fail(400, `${field}: no puede pasar de ${es(max)}`);
  return n;
}

/** Como `optionalNumber`, para lo que se cuenta de uno en uno (piezas, días, años): con decimales, 400. */
export function optionalInteger(value: unknown, field: string, min: number, max: number): number | null {
  const n = optionalNumber(value, field, min, max);
  if (n !== null && !Number.isInteger(n)) fail(400, `${field}: tiene que ser un número entero, sin decimales`);
  return n;
}

/** El nombre de una persona: letras, espacios, guiones, puntos y apóstrofos. Con números u otros signos, 400. */
export function nombrePersona(value: unknown, field = 'el nombre', max = 100): string {
  const n = text(value, field, max);
  if (!/^[\p{L}\p{M}\s.,'’·ªº-]+$/u.test(n)) fail(400, `Revisa ${field}: no lleva números ni signos`);
  return n;
}

/** Un valor de una lista cerrada. Si no está, 400 con `field` en el mensaje. */
export function oneOf<T extends string>(value: unknown, options: readonly T[], field: string): T {
  if (typeof value !== 'string' || !(options as readonly string[]).includes(value)) fail(400, `${field} no válido`);
  return value as T;
}

/** Un parámetro numérico de la ruta (`/api/ordenes/:id`). Si no es un entero positivo, responde 404. */
export function param(c: Context, name = 'id'): number {
  const n = Number(c.req.param(name));
  if (!Number.isInteger(n) || n <= 0) fail(404, 'No encontrado');
  return n;
}

/** Fecha y hora UTC en el formato de SQLite (`datetime('now')`): `2026-11-28 16:45:00`. */
export const nowStamp = (now = new Date()): string => now.toISOString().replace('T', ' ').slice(0, 19);

/**
 * Un momento en UTC («2027-01-31 22:15:00»). Tiene que traer su zona (la «Z» o «+01:00»), porque
 * sin ella algo que pasa de noche podría acabar en otro día.
 */
export function momento(v: unknown, nombre: string): string | null {
  if (v === undefined || v === null || v === '') return null;
  const t = typeof v === 'string' && /^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:\d\d)$/.test(v) ? Date.parse(v) : NaN;
  return Number.isNaN(t) ? fail(400, `${nombre}: fecha no válida`) : nowStamp(new Date(t));
}
/** Una fecha `AAAA-MM-DD` válida, o null. */
export const isoDate = (v: unknown): string | null => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  // `Date` convierte el 30 de febrero en el 2 de marzo en vez de rechazarlo.
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? v : null;
};

/** Una fecha `AAAA-MM-DD` opcional: vacía, null; mal escrita, 400. */
export function optionalDate(v: unknown, field: string): string | null {
  if (v === null || v === undefined || v === '') return null;
  return isoDate(v) ?? fail(400, `${field}: fecha no válida`);
}

/** El id de otra tabla, opcional: vacío o 0, null. */
export const optionalId = (v: unknown, field: string): number | null =>
  v === 0 || v === '0' ? null : optionalNumber(v, field, 1, Number.MAX_SAFE_INTEGER);

/** Un sí/no que llega como booleano o 0/1. Si no llega, `porDefecto`. */
export const flag = (v: unknown, porDefecto: boolean): 0 | 1 =>
  (v === undefined || v === null ? porDefecto : Boolean(v)) ? 1 : 0;

/** Un código de tabla maestra: en mayúsculas, letras, números, puntos, guiones y guiones bajos. */
export function codigoMaestro(v: unknown, max = 20): string {
  const c = text(v, 'el código', max).toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9._-]*$/.test(c)) fail(400, 'El código solo puede llevar letras, números, puntos y guiones');
  return c;
}

/** Un momento de caducidad: «AAAA-MM-DD» (vale hasta el final de ese día, UTC) o «AAAA-MM-DD HH:MM:SS» (UTC). */
export function caducidad(v: unknown, campo = 'Caducidad'): string | null {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(v) && !Number.isNaN(Date.parse(v)))
    return `${v.replace('T', ' ').slice(0, 16)}${v.length > 16 ? v.slice(16, 19) : ':00'}`;
  const d = isoDate(v);
  if (d) return `${d} 23:59:59`;
  return fail(400, `${campo}: fecha no válida`);
}
