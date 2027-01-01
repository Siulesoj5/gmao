/** Qué máquinas puede atender un proveedor: lo que se dice de la máquina manda sobre lo general. Sin base de datos. */

export const TRATOS = ['preferente', 'alternativo', 'excluido'] as const;
export type Trato = (typeof TRATOS)[number];

export interface Regla {
  activo_id: number | null;
  clase_id: number | null;
  fabricante: string;
  modelo: string;
  /** Vacía, para todo. */
  especialidad: string;
  trato: Trato;
}
export interface Maquina {
  id: number;
  clase_id: number | null;
  fabricante: string;
  modelo: string;
}

const igual = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Cuánto concreta: la máquina, más que su modelo; el modelo, más que el fabricante; y este, más que la clase. 0, no va. */
export function concreta(r: Regla, m: Maquina): number {
  if (r.activo_id !== null) return r.activo_id === m.id ? 4 : 0;
  if (r.fabricante) {
    if (!igual(r.fabricante, m.fabricante)) return 0;
    return r.modelo ? (igual(r.modelo, m.modelo) ? 3 : 0) : 2;
  }
  return r.clase_id !== null && r.clase_id === m.clase_id ? 1 : 0;
}

/**
 * La regla que vale para esa máquina y esa especialidad. Gana la más concreta; entre iguales, la de la especialidad; y si
 * aún empatan, la que excluye.
 */
export function queVale<R extends Regla>(reglas: readonly R[], m: Maquina, especialidad = ''): R | null {
  const valor = (r: R) => concreta(r, m) * 4 + (r.especialidad ? 2 : 0) + (r.trato === 'excluido' ? 1 : 0);
  let mejor: R | null = null;
  for (const r of reglas) {
    if (!concreta(r, m) || (r.especialidad && r.especialidad !== especialidad)) continue;
    if (!mejor || valor(r) > valor(mejor)) mejor = r;
  }
  return mejor;
}
