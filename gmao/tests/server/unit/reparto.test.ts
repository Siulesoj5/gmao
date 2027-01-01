import { describe, expect, it } from 'vitest';
import { comprobarPartes, segunPartes } from '../../../apps/server/src/features/costes/domain/reparto.ts';

describe('reparto de costes', () => {
  it('siempre suma el importe, al céntimo', () => {
    expect(segunPartes(100, [33.33, 33.33, 33.34])).toEqual([33.33, 33.33, 33.34]);
    expect(segunPartes(0.05, [50, 50])).toEqual([0.03, 0.02]);
    expect(segunPartes(10.01, [70, 20, 10])).toEqual([7.01, 2, 1]);
  });
  it('tiene que sumar 100 justos y sin repetir', () => {
    const m = (activo_id: number, pct: number) => ({ activo_id, centro_coste: null, pct });
    expect(() => comprobarPartes([m(1, 33.33), m(2, 33.33), m(3, 33.34)])).not.toThrow();
    expect(() => comprobarPartes([m(1, 50), m(2, 49.99)])).toThrow('99.99');
    expect(() => comprobarPartes([m(1, 50), m(1, 50)])).toThrow('repetida');
    expect(() => comprobarPartes([m(1, 0), m(2, 100)])).toThrow();
    expect(() => comprobarPartes([m(1, 100)])).toThrow();
  });
});
