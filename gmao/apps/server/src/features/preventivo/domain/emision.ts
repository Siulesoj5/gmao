import type { EMISIONES } from './vencimiento.ts';

export type Emision = (typeof EMISIONES)[number];
/** Por qué una orden espera a que alguien la acepte. */
export type PorQue = 'plan' | 'organizacion' | 'tope';

/**
 * ¿Se manda sola (null) o espera, y por qué? Manda lo que diga el plan y, si no dice nada, la organización. Aunque se
 * mande sola, a partir del `tope` de un día (0: sin tope) las demás esperan: una fecha mal puesta en muchas máquinas no
 * llena el taller de órdenes.
 */
export function porQueEspera(x: { plan: Emision | null; sola: boolean; tope: number; hechas: number }): PorQue | null {
  if (x.plan === 'propuesta') return 'plan';
  if (x.plan === null && !x.sola) return 'organizacion';
  return x.tope > 0 && x.hechas >= x.tope ? 'tope' : null;
}
