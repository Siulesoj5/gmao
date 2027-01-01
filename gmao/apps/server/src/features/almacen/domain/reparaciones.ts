/** Piezas que se arreglan y vuelven al almacén. Sin base de datos. */

export const ESTADOS_REPARACION = ['por_reparar', 'reparando', 'por_comprobar', 'apta', 'baja'] as const;
export type EstadoReparacion = (typeof ESTADOS_REPARACION)[number];
export const ACCIONES_REPARACION = ['enviar', 'arreglada', 'comprobar', 'tirar'] as const;
export type AccionReparacion = (typeof ACCIONES_REPARACION)[number];

/** Desde dónde se puede hacer cada cosa. Nada llega a servir sin comprobarlo antes. */
const DESDE: Record<AccionReparacion, readonly EstadoReparacion[]> = {
  enviar: ['por_reparar'],
  arreglada: ['por_reparar', 'reparando'],
  comprobar: ['por_comprobar'],
  tirar: ['por_reparar', 'reparando', 'por_comprobar'],
};
export const sePuede = (accion: AccionReparacion, estado: EstadoReparacion): boolean => DESDE[accion].includes(estado);

/**
 * A cuánto entra cada una en el almacén: lo que valía al salir de él más lo que ha costado arreglarla, repartido entre
 * las que han quedado bien. El Plan General de Contabilidad (Real Decreto 1514/2007, norma de registro y valoración
 * 10.ª «Existencias») valora las existencias por su coste. Una pieza quitada de una máquina ya se contó como gasto
 * cuando se puso, así que solo cuenta el arreglo: si se volviera a contar entera, se pagaría dos veces.
 */
export const precioReparada = (r: { valor: number; cantidad: number; coste: number }, aptas: number): number =>
  Math.round(((r.valor * r.cantidad + r.coste) / aptas) * 1e4) / 1e4;
