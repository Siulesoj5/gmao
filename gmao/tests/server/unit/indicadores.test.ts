import { describe, expect, it } from 'vitest';
import { indicadores } from '../../../apps/server/src/features/indicadores/domain/kpi.ts';
import { pareto } from '../../../apps/server/src/features/indicadores/domain/pareto.ts';

// Valores calculados a mano. Definiciones: UNE-EN 13306:2018 (MTBF, MTTR, disponibilidad) y UNE-EN 15341:2020.
describe('indicadores (MTBF, MTTR, disponibilidad)', () => {
  it('1000 h de funcionamiento, 4 fallos y 10 h de parada', () => {
    // MTBF = 1000 / 4 = 250 h; MTTR = 10 / 4 = 2,5 h; A = 1000 / (1000 + 10) = 99,0099… % → 99,01 %
    // Preventivo: 30 h de 50 h de trabajo = 60 %
    expect(
      indicadores({
        horasFuncionamiento: 1000,
        fallos: 4,
        fallosConParada: 4,
        horasParadaFallos: 10,
        horasTrabajoPreventivo: 30,
        horasTrabajoTotal: 50,
      }),
    ).toEqual({ mtbf: 250, mttr: 2.5, disponibilidad: 99.01, porcentaje_preventivo: 60 });
  });

  it('redondea: MTBF a la décima, MTTR y disponibilidad a la centésima', () => {
    // MTBF = 500 / 3 = 166,666… → 166,7; MTTR = 7 / 3 = 2,333… → 2,33; A = 500 / 507 = 98,6193… % → 98,62 %
    // Preventivo: 1 / 3 = 33,333… % → 33,3 %
    expect(
      indicadores({
        horasFuncionamiento: 500,
        fallos: 3,
        fallosConParada: 3,
        horasParadaFallos: 7,
        horasTrabajoPreventivo: 1,
        horasTrabajoTotal: 3,
      }),
    ).toEqual({ mtbf: 166.7, mttr: 2.33, disponibilidad: 98.62, porcentaje_preventivo: 33.3 });
  });

  it('sin fallos, MTBF y MTTR no se pueden calcular (ni cero ni infinito) y la disponibilidad es del 100 %', () => {
    expect(
      indicadores({
        horasFuncionamiento: 200,
        fallos: 0,
        fallosConParada: 0,
        horasParadaFallos: 0,
        horasTrabajoPreventivo: 0,
        horasTrabajoTotal: 0,
      }),
    ).toEqual({ mtbf: null, mttr: null, disponibilidad: 100, porcentaje_preventivo: null });
  });

  it('sin horas registradas no hay disponibilidad', () => {
    const r = indicadores({
      horasFuncionamiento: 0,
      fallos: 0,
      fallosConParada: 0,
      horasParadaFallos: 0,
      horasTrabajoPreventivo: 0,
      horasTrabajoTotal: 0,
    });
    expect(r.disponibilidad).toBeNull();
  });
});

describe('pareto', () => {
  it('ordena de mayor a menor y acumula: 50, 30, 15 y 5 → 50 %, 80 %, 95 %, 100 %', () => {
    const barras = pareto([
      { clave: 'C', valor: 15 },
      { clave: 'A', valor: 50 },
      { clave: 'D', valor: 5 },
      { clave: 'B', valor: 30 },
    ]);
    expect(barras.map((b) => [b.clave, b.porcentaje, b.acumulado])).toEqual([
      ['A', 50, 50],
      ['B', 30, 80],
      ['C', 15, 95],
      ['D', 5, 100],
    ]);
  });

  it('redondea a la décima: 2 y 1 → 66,7 % y 33,3 %, y el acumulado acaba en 100 %', () => {
    expect(
      pareto([
        { clave: 'x', valor: 1 },
        { clave: 'y', valor: 2 },
      ]),
    ).toEqual([
      { clave: 'y', valor: 2, porcentaje: 66.7, acumulado: 66.7 },
      { clave: 'x', valor: 1, porcentaje: 33.3, acumulado: 100 },
    ]);
  });

  it('con empates ordena por nombre y deja fuera lo que vale cero', () => {
    const barras = pareto([
      { clave: 'b', valor: 1 },
      { clave: 'cero', valor: 0 },
      { clave: 'a', valor: 1 },
    ]);
    expect(barras.map((b) => b.clave)).toEqual(['a', 'b']);
  });

  it('sin datos no hay barras', () => {
    expect(pareto([])).toEqual([]);
  });
});
