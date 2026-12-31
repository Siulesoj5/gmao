import { describe, expect, it } from 'vitest';
import { avisosDe, clasificarAbc, rotacionAnual } from '../../../apps/server/src/features/almacen/domain/analisis.ts';

describe('clasificación ABC', () => {
  it('reparte por lo gastado, con los porcentajes hechos a mano', () => {
    // Total 1000: 600 (60 %), 200 (80 %), 100 (90 %), 60 (96 %), 40 (100 %).
    const r = clasificarAbc(
      [40, 600, 0, 100, 200, 60].map((importe, id) => ({ id, importe })),
      80,
      95,
    );
    expect(r.map((x) => [x.importe, x.porcentaje, x.acumulado, x.clase])).toEqual([
      [600, 60, 60, 'A'],
      [200, 20, 80, 'A'],
      [100, 10, 90, 'B'],
      [60, 6, 96, 'B'],
      [40, 4, 100, 'C'],
    ]);
  });
  it('el que más gasta es siempre A, y sin gasto no hay clases', () => {
    expect(clasificarAbc([{ id: 1, importe: 5 }], 80, 95)[0]!.clase).toBe('A');
    expect(clasificarAbc([{ id: 1, importe: 0 }], 80, 95)).toEqual([]);
  });
});

it('la rotación es lo gastado en un año entre la media de lo que había', () => {
  // 30 gastados en medio año (182,5 días) son 60 al año; había 25 y quedan 15: media 20.
  expect(rotacionAnual(30, 25, 15, 182.5)).toBe(3);
  expect(rotacionAnual(30, 0, 0, 365)).toBeNull();
});

describe('qué conviene mirar', () => {
  const base = { existencias: 10, gastado: 0, dias: 365, critico: false, estaba: true, maximo: null };
  const ver = (x: object) =>
    avisosDe({ ...base, plazo_dias: null, en_camino: false, caduca: false, ...x } as Parameters<typeof avisosDe>[0]);
  it('parado, salvo los críticos y los recién comprados', () => {
    expect(ver({}).avisos).toEqual(['parado']);
    expect(ver({ critico: true }).avisos).toEqual([]);
    expect(ver({ estaba: false }).avisos).toEqual([]);
  });
  it('de más: por encima del máximo o para más de dos años', () => {
    expect(ver({ gastado: 4 }).avisos).toEqual(['de_mas']); // 10 / 4 = 2,5 años
    expect(ver({ gastado: 6 }).avisos).toEqual([]); // 1,7 años
    expect(ver({ gastado: 4, maximo: 10 }).avisos).toEqual([]);
    expect(ver({ gastado: 50, maximo: 9 }).avisos).toEqual(['de_mas']);
  });
  it('no llega: se acaba antes de que venga el pedido', () => {
    // 73 al año son 0,2 al día: 10 duran 50 días.
    expect(ver({ gastado: 73, plazo_dias: 60 })).toEqual({ cobertura_dias: 50, avisos: ['no_llega'] });
    expect(ver({ gastado: 73, plazo_dias: 50 }).avisos).toEqual([]);
    expect(ver({ gastado: 73, plazo_dias: 60, en_camino: true }).avisos).toEqual([]);
  });
});
