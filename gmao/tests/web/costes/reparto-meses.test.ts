import { describe, expect, it } from 'vitest';
import { fraccionPrevista, repartoComo } from '../../../apps/web/src/lib/features/costes/resumen.ts';

describe('presupuesto por meses', () => {
  it('lo que toca llevar hoy sigue el reparto', () => {
    // 1200 € con la mitad en agosto: hasta el 15 de junio tocan 5 meses y medio de los once que se reparten 600 €.
    const meses = [...Array<number>(7).fill(600 / 11), 600, ...Array<number>(4).fill(600 / 11)];
    expect(fraccionPrevista(meses, 2026, '2026-06-15')).toBeCloseTo((5.5 * (600 / 11)) / 1200, 6);
    expect(fraccionPrevista(meses, 2026, '2026-08-31')).toBeCloseTo((7 * (600 / 11) + 600) / 1200, 6);
    expect(fraccionPrevista(meses, 2025, '2026-06-15')).toBe(1);
    expect(fraccionPrevista(meses, 2027, '2026-06-15')).toBe(0);
  });
  it('copiar lo gastado el año anterior suma siempre 100', () => {
    const r = repartoComo([100, 100, 100, 0, 0, 0, 0, 0, 0, 0, 0, 0])!;
    expect(r.slice(0, 3)).toEqual([33.4, 33.3, 33.3]);
    expect(Math.round(r.reduce((s, x) => s + x, 0) * 10) / 10).toBe(100);
    expect(repartoComo(Array<number>(12).fill(0))).toBeNull();
  });
});
