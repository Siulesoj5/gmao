import { describe, expect, it } from 'vitest';
import {
  leerMatriz,
  leerPlazos,
  MATRIZ_INICIAL,
  matrizANumeros,
  pideMotivo,
  prioridadSugerida,
} from '../../apps/server/src/features/atencion/domain/politica.ts';

describe('prioridad de una avería', () => {
  it('sale de la tabla, y sin evaluar no sale ninguna', () => {
    expect(prioridadSugerida(MATRIZ_INICIAL, 1, 1)).toBe(1);
    expect(prioridadSugerida(MATRIZ_INICIAL, 1, 4)).toBe(2);
    expect(prioridadSugerida(MATRIZ_INICIAL, 4, 1)).toBe(3);
    expect(prioridadSugerida(MATRIZ_INICIAL, 4, null)).toBeNull();
  });

  it('la tabla no deja que lo más grave o urgente tenga menos prioridad', () => {
    const m = matrizANumeros(MATRIZ_INICIAL);
    expect(leerMatriz(m)).toBe(MATRIZ_INICIAL);
    expect(() => leerMatriz([[4, 1, 1, 2], ...m.slice(1)])).toThrow();
    expect(() => leerMatriz(m.slice(1))).toThrow();
    expect(() => leerMatriz([[1, 1, 1, 5], ...m.slice(1)])).toThrow();
  });

  it('pide el motivo al apartarse de la tabla y al bajar un peligro', () => {
    const p = (prioridad: number, riesgo = false) => ({ prioridad, riesgo });
    expect(pideMotivo(p(3), p(2), null)).toBe(false);
    expect(pideMotivo(p(3), p(2), 2)).toBe(false);
    expect(pideMotivo(p(3), p(4), 2)).toBe(true);
    expect(pideMotivo(p(3), p(3), 2)).toBe(false);
    expect(pideMotivo(p(1, true), p(2, true), 2)).toBe(true);
    expect(pideMotivo(p(1, true), p(1, false), null)).toBe(true);
    expect(pideMotivo(p(3), p(3, true), null)).toBe(true);
  });
});

describe('plazos', () => {
  const p = (prioridad: number, hito: string, horas: number) => ({ prioridad, hito, horas });
  it('van en orden, sin repetir y sin dar más tiempo a lo más prioritario', () => {
    expect(leerPlazos([p(1, 'revisar', 0.25), p(1, 'resolver', 8), p(2, 'resolver', 8)])).toHaveLength(3);
    for (const mal of [
      [p(1, 'empezar', 9), p(1, 'resolver', 8)],
      [p(1, 'resolver', 9), p(2, 'resolver', 8)],
      [p(1, 'resolver', 9), p(1, 'resolver', 9)],
      [p(1, 'otro', 9)],
      [p(1, 'resolver', 0)],
      [p(5, 'resolver', 1)],
    ])
      expect(() => leerPlazos(mal)).toThrow();
  });
});
