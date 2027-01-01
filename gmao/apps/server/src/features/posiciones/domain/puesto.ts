import { fail } from '../../../shared/errors.ts';

/** Qué se hace con un plan del puesto cuando la máquina es otra. */
export const DECISIONES = ['sigue', 'empieza', 'no_vale'] as const;
export type Decision = (typeof DECISIONES)[number];

/**
 * Las horas desde las que cuenta el plan en la máquina nueva.
 *
 * Con «sigue», las que la anterior llevaba desde la última vez cuentan también: si tocaba cada 500 h y llevaba 300, a la
 * nueva le quedan 200. El número puede salir negativo cuando la nueva tiene menos horas que esas; no es un error, es
 * desde dónde se cuenta. Con «empieza», desde las que tiene la nueva.
 */
export function horasDesde(
  d: Exclude<Decision, 'no_vale'>,
  x: { ultimas: number; horasAnterior: number; horasNueva: number },
): number {
  if (d === 'empieza') return x.horasNueva;
  return Math.round((x.horasNueva - Math.max(0, x.horasAnterior - x.ultimas)) * 100) / 100;
}

/** El cambio no puede ser en el futuro ni antes de que entrara la que hay. */
export function comprobarCuando(cuando: string, ahora: string, desdeActual: string | null): void {
  if (cuando > ahora) fail(400, 'No puede ser más adelante');
  if (desdeActual !== null && cuando < desdeActual)
    fail(400, 'No puede ser antes de que entrara la máquina que hay ahora');
}
