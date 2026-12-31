/**
 * Lo que sabe hacer cada persona, comparado con lo que se pide. Reglas sin base de datos.
 *
 * `null` es «sin evaluar», que no es lo mismo que 0 («no sabe»): los dos dejan sin cumplir lo que se pide, pero solo
 * el segundo dice algo de la persona.
 */
export const METODOS = ['observacion', 'prueba', 'experiencia', 'formacion', 'propia'] as const;
export const NOMBRE_NIVEL = ['no sabe', 'con ayuda', 'sin ayuda', 'experta', 'puede enseñar'] as const;

/** Desde este nivel la persona lo hace sola, y cuenta para saber cuántas lo cubren. */
export const SOLA = 2;
/** Personas que tienen que saber hacer solas lo que es crítico. */
export const MINIMO_CRITICA = 2;

export interface Pide {
  competencia_id: number;
  nombre: string;
  nivel: number;
}

/** Lo que se pide y la persona no llega a tener, una vez por competencia, con el nivel más alto que se pide. */
export function noLlega<T extends Pide>(pide: readonly T[], tiene: ReadonlyMap<number, number | null>): T[] {
  const mas = new Map<number, T>();
  for (const p of pide) if (p.nivel > (mas.get(p.competencia_id)?.nivel ?? 0)) mas.set(p.competencia_id, p);
  return [...mas.values()].filter((p) => (tiene.get(p.competencia_id) ?? -1) < p.nivel);
}

/** «Alinear acoplamientos (sin ayuda)». */
export const enPalabras = (p: Pide): string => `${p.nombre} (${NOMBRE_NIVEL[p.nivel]})`;
