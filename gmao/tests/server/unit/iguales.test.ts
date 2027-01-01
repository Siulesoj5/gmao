import { expect, it } from 'vitest';
import { falta } from '../../../apps/web/src/lib/features/indicadores/iguales.ts';
import { compararIguales } from '../../../apps/server/src/features/indicadores/domain/iguales.ts';

const m = (id: number, horas: number, averias: number, con_parada = averias, horas_parada = con_parada * 2) => ({
  ...{ id, codigo: `T-${id}`, nombre: 'Torno' },
  ...{ horas, averias, con_parada, horas_parada },
});

it('calcula las de cada una y las de todas juntas sumando, no con la media', () => {
  // A mano: 1000 h y 5 averías, MTBF 200; 3000 h y 3 averías, MTBF 1000; juntas, 4000 / 8 = 500 (la media daría 600).
  const r = compararIguales([m(1, 1000, 5), m(2, 3000, 3)]);
  expect(r.maquinas.map((x) => x.mtbf)).toEqual([200, 1000]);
  expect(r.conjunto).toMatchObject({ mtbf: 500, mttr: 2, averias: 8, horas: 4000 });
  // 4000 / (4000 + 16) = 99,60 %.
  expect(r.conjunto.disponibilidad).toBe(99.6);
  // La primera: 5 por 1000 h contra 1 por 1000 h.
  expect(r.maquinas.map((x) => [x.veces, x.falla_mas])).toEqual([
    [5, true],
    [0.2, false],
  ]);
});

it('con pocas averías o sin horas no se señala a nadie', () => {
  const r = compararIguales([m(1, 1000, 2), m(2, 3000, 1), m(3, 0, 9, 4)]);
  expect(r.maquinas.map((x) => x.falla_mas)).toEqual([false, false, false]);
  expect(r.maquinas[2]).toMatchObject({ mtbf: null, disponibilidad: null, veces: null, mttr: 2 });
  // La que no dice sus horas no cuenta: 4000 h y 3 averías.
  expect(r).toMatchObject({ sin_horas: 1, conjunto: { mtbf: 1333.3, averias: 12 } });
  expect(compararIguales([]).conjunto.mtbf).toBeNull();
});

it('dice lo que falta apuntar', () => {
  expect(falta(m(1, 10, 2))).toBe('');
  expect(falta(m(1, 0, 3, 2))).toBe('Faltan las horas de uso. Falta cuánto paró en una avería');
});
