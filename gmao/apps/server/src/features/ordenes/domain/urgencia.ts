import { fail } from '../../../shared/errors.ts';

/** Lo que dice quien revisa una urgencia ya atendida. */
export const REVISIONES = ['bien', 'mejorar', 'podia_esperar'] as const;

/** Días que puede tardar en apuntarse: más atrás ya no es una urgencia que no dio tiempo a apuntar. */
export const DIAS_PARA_APUNTARLA = 30;

/**
 * Un momento de quien la atendió, en UTC («2027-01-31 22:15:00»). Tiene que traer su zona (la «Z» o «+01:00»), porque
 * sin ella una avería de noche podría acabar en otro día.
 */
export function momento(v: unknown, nombre: string): string | null {
  if (v === undefined || v === null || v === '') return null;
  const t = typeof v === 'string' && /^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:\d\d)$/.test(v) ? Date.parse(v) : NaN;
  return Number.isNaN(t) ? fail(400, `${nombre}: fecha no válida`) : sello(t);
}
const sello = (t: number) => new Date(t).toISOString().replace('T', ' ').slice(0, 19);

/** Cuándo empezó y acabó, comprobado: en ese orden, no en el futuro y no hace más de 30 días. */
export function cuandoFue(b: { empezo?: unknown; acabo?: unknown }, ahora = Date.now()) {
  const empezo = momento(b.empezo, 'Cuándo empezó') ?? fail(400, 'Falta cuándo empezó');
  const acabo = momento(b.acabo, 'Cuándo acabó');
  // Un minuto de margen: los relojes no van iguales.
  const tope = sello(ahora + 60_000);
  if (empezo > tope || (acabo !== null && acabo > tope)) fail(400, 'No puede ser más adelante');
  if (acabo !== null && acabo < empezo) fail(400, 'No puede acabar antes de empezar');
  if (empezo < sello(ahora - DIAS_PARA_APUNTARLA * 86_400_000))
    fail(400, `Han pasado más de ${DIAS_PARA_APUNTARLA} días: crea una orden normal`);
  return { empezo, acabo };
}
