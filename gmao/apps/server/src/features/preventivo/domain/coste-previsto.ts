/**
 * Lo que costará cada vez que se haga un plan, con las mismas partidas que una orden (`costes/domain/coste.ts`): mano de
 * obra propia, materiales y servicios de fuera. Un dato que no se sabe no vale cero: se dice cuál falta.
 */

export type Falta = 'horas' | 'tarifa' | 'precio' | 'servicio';

export interface PlanCoste {
  /** Horas que dice su gama. */
  horas: number | null;
  /** Lo hace un proveedor: las horas no las pone el equipo. */
  externo: boolean;
  coste_servicio: number | null;
  /** Coste medio por hora de quien lo puede hacer. */
  tarifa: number | null;
  materiales: readonly { cantidad: number; precio: number }[];
}

export interface CosteCadaVez {
  mano_obra: number;
  materiales: number;
  servicio: number;
  /** La suma de lo que se sabe. */
  total: number;
  falta: Falta[];
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function costeCadaVez(p: PlanCoste): CosteCadaVez {
  const falta: Falta[] = [];
  if (p.externo) {
    if (p.coste_servicio === null) falta.push('servicio');
  } else if (p.horas === null) falta.push('horas');
  else if (p.horas > 0 && !p.tarifa) falta.push('tarifa');
  if (p.materiales.some((m) => !(m.precio > 0))) falta.push('precio');
  const mano_obra = p.externo ? 0 : r2((p.horas ?? 0) * (p.tarifa ?? 0));
  const materiales = r2(p.materiales.reduce((s, m) => s + m.cantidad * m.precio, 0));
  const servicio = p.externo ? r2(p.coste_servicio ?? 0) : 0;
  return { mano_obra, materiales, servicio, total: r2(mano_obra + materiales + servicio), falta };
}

/** La tarifa de una especialidad: la media de quienes la tienen o, si no hay nadie, la de todo el equipo. */
export function tarifaDe(
  equipo: readonly { especialidad: string; coste_hora: number }[],
  especialidad: string,
): number | null {
  const suyos = equipo.filter((x) => especialidad && x.especialidad === especialidad);
  const quienes = suyos.length ? suyos : equipo;
  return quienes.length ? quienes.reduce((s, x) => s + x.coste_hora, 0) / quienes.length : null;
}

/** Con cuántas veces hechas se puede decir algo de lo que se tarda o se gasta. */
export const VECES_MINIMAS = 3;
/** Cuánto se tiene que separar lo real de lo previsto, en %, para mirar la gama. */
export const SEPARACION = 20;

/** Cuánto se separa la media real de lo previsto, en %. Null si no hay con qué comparar. */
export const separacion = (real: number | null, previsto: number | null): number | null =>
  real === null || !previsto ? null : Math.round(((real - previsto) / previsto) * 100);

export const hayQueMirar = (veces: number, ...separaciones: (number | null)[]): boolean =>
  veces >= VECES_MINIMAS && separaciones.some((s) => s !== null && Math.abs(s) >= SEPARACION);
