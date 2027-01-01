import { describe, expect, it } from 'vitest';
import { cadena, tapado, valorar } from '../../../apps/server/src/features/costes/domain/paradas.ts';

const p = (id: number, activo_id: number, inicio: number, horas: number, mas = {}) => ({
  ...{ id, activo_id, inicio, horas, dia: '2026-06-01', recuperadas: 0, ...mas },
});
const t = (activo_id: number, euros_hora: number, desde = '2026-01-01') => ({ activo_id, euros_hora, desde });
// 1 es la línea; 2 va dentro de 1; 3, dentro de 2; 4, suelta.
const padres = new Map<number, number | null>([
  ...([
    [1, null],
    [2, 1],
    [3, 2],
    [4, null],
  ] as [number, number | null][]),
]);
const por = (r: ReturnType<typeof valorar>) => new Map(r.map((x) => [x.id, x]));

describe('coste de las paradas', () => {
  it('lo tapado no se cuenta dos veces', () => {
    // De 0 a 10 tapan 1–4 y 3–6: cinco horas, no seis.
    expect(
      tapado(
        [0, 10],
        [
          [3, 6],
          [1, 4],
        ],
      ),
    ).toBe(5);
    expect(
      tapado(
        [0, 10],
        [
          [-5, 20],
          [2, 3],
        ],
      ),
    ).toBe(10);
    expect(tapado([0, 10], [[10, 12]])).toBe(0);
  });
  it('dos órdenes a la vez en la misma máquina: la segunda solo cuenta lo que no coincide', () => {
    // 8–12 y 10–15 a 100 €/h: son 7 horas paradas, 700 €.
    const r = por(valorar([p(2, 4, 10, 5), p(1, 4, 8, 4)], [t(4, 100)], padres));
    expect(r.get(1)).toMatchObject({ repetidas: 0, perdidas: 4, coste: 400 });
    expect(r.get(2)).toMatchObject({ repetidas: 2, perdidas: 3, coste: 300 });
  });
  it('si para la línea, no se cuenta también la máquina de dentro', () => {
    const r = por(valorar([p(1, 2, 0, 6), p(2, 1, 4, 4)], [t(1, 500), t(2, 100)], padres));
    expect(r.get(2)).toMatchObject({ perdidas: 4, coste: 2000 });
    expect(r.get(1)).toMatchObject({ repetidas: 2, perdidas: 4, coste: 400 });
  });
  it('sin tarifa propia, la de aquella en la que va; sin ninguna, no se sabe', () => {
    const r = por(valorar([p(1, 3, 0, 2), p(2, 4, 0, 2)], [t(1, 50)], padres));
    expect(r.get(1)).toMatchObject({ ambito: 1, coste: 100 });
    expect(r.get(2)).toMatchObject({ ambito: null, perdidas: 2, euros_hora: null, coste: null });
  });
  it('lo recuperado no se pierde, y vale la tarifa del día en que paró', () => {
    const tarifas = [t(4, 10), t(4, 20, '2026-06-01'), t(4, 30, '2026-07-01'), t(4, 25, '2026-06-01')];
    const r = por(valorar([p(1, 4, 0, 5, { recuperadas: 2 }), p(2, 4, 90, 1, { recuperadas: 3 })], tarifas, padres));
    // 3 h a 25 €, la última que se puso para ese día.
    expect(r.get(1)).toMatchObject({ perdidas: 3, euros_hora: 25, coste: 75 });
    expect(r.get(2)).toMatchObject({ perdidas: 0, coste: 0 });
  });
  it('un árbol que da la vuelta no se queda colgado', () => {
    expect(
      cadena(
        1,
        new Map([
          [1, 2],
          [2, 1],
        ]),
      ),
    ).toEqual([1, 2]);
  });
});
