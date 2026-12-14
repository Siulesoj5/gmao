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
  return value.trim().slice(0, max);
}

/** Un texto opcional: lo que no sea texto se queda en ''. */
export function optionalText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/** Un número opcional dentro de [min, max]. Vacío: null. Fuera de rango o no numérico: 400. */
export function optionalNumber(value: unknown, field: string, min: number, max: number): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) fail(400, `${field}: no es un número válido`);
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

/** Una fecha `AAAA-MM-DD` válida, o null. */
export const isoDate = (v: unknown): string | null =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null;
