/** Cuánto del presupuesto de un año se puede pasar al siguiente. Reglas sin base de datos (ADR 0213). */
const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Nunca más de lo que sobró. Si la empresa no deja pasar todo lo que sobra, solo lo que ya estaba encargado a un
 * proveedor y se pagará el año siguiente.
 */
export const sePuedePasar = (sobro: number, encargado: number, todo: boolean): number =>
  r2(Math.max(0, todo ? sobro : Math.min(sobro, encargado)));
