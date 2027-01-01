/** Si un encargo cabe en lo que queda del presupuesto. Reglas sin base de datos. */

export interface Ambito {
  /** Nulo: todo el taller. */
  maquina: string | null;
  presupuesto: number;
  gastado: number;
  comprometido: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Lo que queda libre en cada ámbito y cuánto faltaría para el encargo. Los que no tienen presupuesto no cuentan. */
export function cabe(ambitos: readonly Ambito[], importe: number) {
  const lista = ambitos
    .filter((a) => a.presupuesto > 0)
    .map((a) => {
      const libre = r2(a.presupuesto - a.gastado - a.comprometido);
      return {
        ...a,
        gastado: r2(a.gastado),
        comprometido: r2(a.comprometido),
        libre,
        falta: r2(Math.max(0, importe - libre)),
      };
    });
  return { ambitos: lista, falta: Math.max(0, ...lista.map((a) => a.falta)) };
}

/** Una avería urgente o con peligro no espera al presupuesto: se aprueba explicándolo y se arregla después. */
export const esUrgente = (o: { prioridad: number; riesgo: number | boolean }): boolean =>
  o.prioridad === 1 || Boolean(o.riesgo);
