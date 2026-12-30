/**
 * Riesgos y oportunidades (ISO 9001:2015, 6.1). La norma no pide ninguna forma de puntuar: esta es la matriz de
 * probabilidad por impacto de la ISO 31010, B.10.3, con cinco pasos en cada lado y los límites que ponga cada organización.
 */
export const NIVELES = ['bajo', 'medio', 'alto'] as const;
export type Nivel = (typeof NIVELES)[number];
export interface Limites {
  medio: number;
  alto: number;
}

/** De 1 a 25. El límite ya cuenta: con el de alto en 12, un 3 × 4 es alto. */
export function nivelDe(probabilidad: number, impacto: number, l: Limites): Nivel {
  const n = probabilidad * impacto;
  if (n >= l.alto) return 'alto';
  return n >= l.medio ? 'medio' : 'bajo';
}
