import { mesesDesde } from '../../preventivo/domain/prevision.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';

/** Cómo se mira el trabajo que viene: por días (dos semanas), por semanas (diez) o por meses (seis). */
export const CADA = ['dia', 'semana', 'mes'] as const;
export type Cada = (typeof CADA)[number];

export interface Periodo {
  desde: string;
  hasta: string;
}

/** Los periodos, seguidos y enteros: el primero es el día, la semana (de lunes a domingo) o el mes de `hoy`. */
export function periodosDe(hoy: string, cada: Cada): Periodo[] {
  if (cada === 'mes')
    return mesesDesde(hoy, 6).meses.map((m) => ({ desde: `${m}-01`, hasta: mesesDesde(`${m}-01`, 1).hasta }));
  const largo = cada === 'dia' ? 1 : 7;
  const lunes = sumarDias(hoy, -((new Date(`${hoy}T00:00:00Z`).getUTCDay() + 6) % 7));
  const primero = cada === 'dia' ? hoy : lunes;
  return Array.from({ length: cada === 'dia' ? 14 : 10 }, (_, i) => ({
    desde: sumarDias(primero, i * largo),
    hasta: sumarDias(primero, i * largo + largo - 1),
  }));
}

/**
 * En qué periodo cae un día: lo atrasado, en el primero, porque sigue por hacer. -1 si es más tarde que el último.
 */
export const periodoDe = (l: readonly Periodo[], dia: string): number =>
  dia < l[0]!.desde ? 0 : l.findIndex((p) => dia <= p.hasta);
