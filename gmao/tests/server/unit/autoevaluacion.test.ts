import { describe, expect, it } from 'vitest';
import {
  DE_ENTRADA,
  leerModelo,
  leerPuntos,
  maximo,
  type Modelo,
  nota,
  total,
} from '../../../apps/server/src/features/autoevaluacion/domain/autoevaluacion.ts';

const m: Modelo = {
  como: ['a', 'b', 'c'],
  resultados: ['d'],
  criterios: [
    { codigo: '1', nombre: 'Uno', guia: '', peso: 100, tipo: 'como' },
    { codigo: '2', nombre: 'Dos', guia: '', peso: 300, tipo: 'resultados' },
  ],
};
describe('puntos de una autoevaluación', () => {
  it('cada criterio es la media de sus preguntas, y pesa lo que diga el modelo', () => {
    // (50 + 60 + 25) / 3 = 45.
    expect(nota([50, 60, 25])).toBe(45);
    expect(nota([50, 50, 25])).toBe(41.7);
    // 100 × 45 % + 300 × 20 % = 45 + 60.
    expect(
      total(
        m,
        new Map([
          ['1', [50, 60, 25]],
          ['2', [20]],
        ]),
      ),
    ).toBe(105);
    expect(total(m, new Map([['1', [50, 60, 25]]]))).toBeNull();
    expect(maximo(m)).toBe(400);
    expect(maximo(DE_ENTRADA)).toBe(1000);
  });
  it('no redondea dos veces', () => {
    // 100 × (50 + 50 + 25) / 3 / 100 = 41,667; tres así, 125 y no 125,1.
    const tres = { ...m, criterios: ['1', '2', '3'].map((codigo) => ({ ...m.criterios[0]!, codigo })) };
    expect(total(tres, new Map(['1', '2', '3'].map((k) => [k, [50, 50, 25]])))).toBe(125);
  });
  it('los puntos van de 5 en 5, y uno por pregunta', () => {
    expect(leerPuntos([0, 55, 100], 3)).toEqual([0, 55, 100]);
    for (const mal of [[1, 2, 3], [50, 50], [50, 50, 105], [50, 50, null], 'x'])
      expect(() => leerPuntos(mal, 3)).toThrow();
  });
  it('un modelo no repite códigos ni deja listas vacías', () => {
    expect(leerModelo({ ...m })).toEqual(m);
    expect(() => leerModelo({ ...m, como: [] })).toThrow();
    expect(() => leerModelo({ ...m, criterios: [m.criterios[0], m.criterios[0]] })).toThrow();
    expect(() => leerModelo({ ...m, criterios: [{ ...m.criterios[0], peso: 0 }] })).toThrow();
  });
});
