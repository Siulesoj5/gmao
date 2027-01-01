import { describe, expect, it } from 'vitest';
import { calcular, loSupuesto } from '../../../apps/web/src/lib/features/costes/prevision.ts';

const a = (anio: number) => ({
  anio,
  lineas: [
    { concepto: 'preventivo' as const, mano_obra: 1000, materiales: 500, externo: 0 },
    { concepto: 'averias' as const, mano_obra: 0, materiales: 200, externo: 300 },
  ],
});
const nada = { nombre: 'x', mano_obra: 0, materiales: 0, externo: 0, averias: 0, imprevistos: 0 };

describe('lo que costará', () => {
  it('sin suponer nada, es la suma a precios de hoy', () => {
    expect(calcular(a(2028), nada, 2027).total).toBe(2000);
    expect(calcular(a(2030), nada, 2027).total).toBe(2000);
  });

  it('cada año sube sobre el anterior, solo en su partida', () => {
    const e = { ...nada, mano_obra: 10 };
    // 1000 × 1,1 = 1100; × 1,1 = 1210. Lo demás sigue en 1000.
    expect(calcular(a(2028), e, 2027).total).toBe(2100);
    expect(calcular(a(2029), e, 2027).total).toBe(2210);
  });

  it('más averías solo encarecen las averías, y los imprevistos van sobre todo', () => {
    const r = calcular(a(2028), { ...nada, externo: 10, averias: 50, imprevistos: 10 }, 2027);
    // Averías: (200 + 330) × 1,5 = 795. Con 1500 de preventivo, 2295; el 10 % son 229,50.
    expect(r.lineas.map((l) => l.importe)).toEqual([1500, 795]);
    expect(r.imprevistos).toBe(229.5);
    expect(r.total).toBe(2524.5);
  });

  it('dice lo que se supuso', () => {
    expect(loSupuesto(nada)).toBe('todo como hasta ahora');
    expect(loSupuesto({ ...nada, mano_obra: 2.5, averias: -10 })).toBe('mano de obra +2,5 % al año · averías −10 %');
  });
});
