import { fail } from '../../../shared/errors.ts';

/**
 * Lo que puede salir en una pantalla del taller. La ve cualquiera que pase por delante: nada lleva nombres de personas,
 * textos escritos a mano ni dinero. Ver docs/ingenieria/adr/0154-pantallas-del-taller.md.
 */
export const BLOQUES_PANTALLA = ['cifras', 'paradas', 'averias', 'hoy'] as const;
export type BloquePantalla = (typeof BLOQUES_PANTALLA)[number];

const esBloque = (v: unknown): v is BloquePantalla => BLOQUES_PANTALLA.includes(v as BloquePantalla);

/** Lo que se quiere enseñar: al menos una cosa, conocida y sin repetir. */
export function leerBloquesPantalla(v: unknown): BloquePantalla[] {
  if (!Array.isArray(v) || !v.length) return fail(400, 'Elige al menos una cosa que enseñar');
  if (!v.every(esBloque) || new Set(v).size !== v.length) return fail(400, 'Hay algo repetido o que no existe');
  return v;
}
/** Lo guardado, sin lo que ya no exista en esta versión del programa. */
export const bloquesDe = (json: string): BloquePantalla[] => (JSON.parse(json) as unknown[]).filter(esBloque);

/** El lunes de la semana de una fecha AAAA-MM-DD. */
export function lunesDe(dia: string): string {
  const d = new Date(`${dia}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
