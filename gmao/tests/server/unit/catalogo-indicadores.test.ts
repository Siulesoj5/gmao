import { describe, expect, it } from 'vitest';
import {
  CATALOGO,
  cumple,
  definicion,
  limitesDe,
  mesAnterior,
  percentil,
  resultado,
} from '../../../apps/server/src/features/indicadores/domain/catalogo.ts';

const mttr = definicion('mttr')!;

describe('catálogo de indicadores', () => {
  it('cada código sale una vez y dice cómo se calcula', () => {
    expect(new Set(CATALOGO.map((d) => d.codigo)).size).toBe(CATALOGO.length);
    expect(CATALOGO.filter((d) => !d.formula || !d.fuera)).toEqual([]);
  });

  it('sin denominador no es cero, es que no se puede calcular', () => {
    expect(resultado(mttr, { numerador: 0, denominador: 0, componentes: [] })).toMatchObject({
      ...{ valor: null, estado: 'no_evaluable' },
    });
    expect(resultado(mttr, { numerador: 0, denominador: 2, componentes: [] })).toMatchObject({
      ...{ valor: 0, estado: 'valido' },
    });
  });

  it('si falta parte se calcula con lo que hay y se dice: 10 h entre 3 averías son 3,33 h', () => {
    const r = resultado(mttr, { numerador: 10, denominador: 3, cobertura: { con: 3, de: 5 }, componentes: [] });
    expect(r).toMatchObject({ valor: 3.33, estado: 'parcial', nota: 'Faltan los datos de 2 de 5' });
  });

  it('entre la meta y el límite es un aviso; justo en la meta va bien', () => {
    const o = { meta: 97, limite: 95 };
    expect([97, 96, 95, 94.9].map((v) => cumple('sube', v, o))).toEqual(['bien', 'aviso', 'aviso', 'mal']);
    expect([4, 5, 6.1].map((v) => cumple('baja', v, { meta: 4, limite: 6 }))).toEqual(['bien', 'aviso', 'mal']);
    expect(cumple('sube', 96, { meta: 97, limite: null })).toBe('mal');
    expect(cumple('sube', null, o)).toBeNull();
    expect(cumple('sin', 5, o)).toBeNull();
  });

  it('entre dos valores, los dos incluidos', () => {
    const o = { meta: 2, hasta: 4, limite: 0.3 };
    expect([2, 3, 4, 1.7, 4.3, 1.6, 4.4].map((v) => cumple('sin', v, o))).toEqual([
      ...['bien', 'bien', 'bien', 'aviso', 'aviso', 'mal', 'mal'],
    ]);
    // Aunque el indicador mejore al bajar, por debajo del intervalo también se sale.
    expect(cumple('baja', 1, { ...o, limite: null })).toBe('mal');
    expect(cumple('baja', null, o)).toBeNull();
  });

  it('mediana y percentil 90 de 1, 2, 4, 8 y 20: 4 y 15,2', () => {
    // Percentil 90: posición (5 − 1) × 0,9 = 3,6 → 8 + 0,6 × (20 − 8) = 15,2.
    const l = [1, 2, 4, 8, 20];
    expect(percentil(l, 0.5)).toBe(4);
    expect(percentil(l, 0.9)).toBeCloseTo(15.2, 10);
    expect(percentil([2, 5], 0.5)).toBe(3.5);
    expect(percentil([], 0.5)).toBeNull();
  });

  it('los límites de cada mes y el mes anterior', () => {
    expect(limitesDe('2028-02')).toEqual({ desde: '2028-02-01', hasta: '2028-02-29' });
    expect(mesAnterior('2027-01-05')).toBe('2026-12');
  });
});
