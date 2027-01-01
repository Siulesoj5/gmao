import { describe, expect, it } from 'vitest';
import { leerFrecuencia } from '../../../apps/server/src/features/importar/domain/frecuencia.ts';

const f = (cada: unknown, unidad?: unknown) => {
  const r = leerFrecuencia(cada, unidad);
  return `${r.frecuencia_valor} ${r.frecuencia_tipo}`;
};

describe('cada cuánto toca un plan, escrito en una hoja', () => {
  it.each([
    [3, 'meses', '3 meses'],
    ['3 meses', '', '3 meses'],
    ['cada 500 h', null, '500 horas'],
    ['Semanal', '', '7 dias'],
    [2, 'Semanas', '14 dias'],
    ['2 años', '', '24 meses'],
    ['', 'Trimestral', '3 meses'],
    ['cada mes', '', '1 meses'],
    [1, 'anual', '12 meses'],
    ['3 meses', 'meses', '3 meses'],
  ])('%s %s son %s', (cada, unidad, sale) => expect(f(cada, unidad)).toBe(sale));

  it.each([
    ['', ''],
    [3, ''],
    [3, 'lunas'],
    [3, 'mensual'],
    ['bimensual', ''],
    ['3 meses', 'horas'],
    ['1,5 meses', ''],
    ['constructor', ''],
  ])('%s %s no se adivina', (cada, unidad) => expect(() => f(cada, unidad)).toThrow(/cada cuánto|unidad/));
});
