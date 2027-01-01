import { medidas, type Tiempos } from '../../servicios/domain/tiempos.ts';

/** Si compensa encargar fuera: lo que hace un proveedor, al lado de lo que hace el personal propio y los demás. */

export const DECISIONES = ['seguir', 'cambiar', 'otro', 'dentro'] as const;
export type Quien = 'suyo' | 'propio' | 'otros';

export interface Trabajo {
  quien: Quien;
  coste: number;
  horas_parada: number | null;
  correctiva: number;
  repite: number;
}
export interface Grupo {
  trabajos: number;
  /** Lo gastado, con las cuotas de sus contratos. */
  coste: number | null;
  coste_medio: number | null;
  parada_media: number | null;
  /** De cada cien averías, cuántas han vuelto en 30 días. */
  repite_pct: number | null;
  /** De cada cien compromisos de llegar o resolver, cuántos ha cumplido. */
  plazos_pct: number | null;
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Las cifras de uno de los tres grupos. Lo que no tiene datos es null, no cero. */
export function agrupar(
  todos: readonly Trabajo[],
  quien: Quien,
  tiempos: readonly Tiempos[],
  cuotas: number,
  ahora: string,
): Grupo {
  const suyos = todos.filter((t) => t.quien === quien);
  const n = suyos.length;
  const coste = r2(suyos.reduce((s, t) => s + t.coste, 0) + cuotas);
  const paradas = suyos.flatMap((t) => (t.horas_parada === null ? [] : [t.horas_parada]));
  const averias = suyos.filter((t) => t.correctiva);
  const plazos = tiempos.flatMap((t) => Object.values(medidas(t, ahora)).map((m) => m.estado));
  const bien = plazos.filter((e) => e === 'a_tiempo').length;
  const mal = plazos.filter((e) => e === 'tarde').length;
  return {
    trabajos: n,
    coste,
    coste_medio: n ? r2(coste / n) : null,
    parada_media: paradas.length ? r1(paradas.reduce((s, h) => s + h, 0) / paradas.length) : null,
    repite_pct: averias.length ? r1((100 * averias.filter((t) => t.repite).length) / averias.length) : null,
    plazos_pct: bien + mal ? r1((100 * bien) / (bien + mal)) : null,
  };
}
