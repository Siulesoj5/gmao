import { describe, expect, it } from 'vitest';
import { DE_LA_LEY, pegas } from '../../../apps/server/src/features/turnos/domain/descansos.ts';
import type { Jornada } from '../../../apps/server/src/features/turnos/domain/jornada.ts';

/** Semanas seguidas desde el lunes 4 de enero de 2027: «6-14», «6-14+16-20» o «» si libra. */
const dias = (...horas: string[]): Jornada[] =>
  horas.map((h, i) => {
    const tramos = h
      ? h.split('+').map((t) => {
          const [de, a] = t.split('-').map((x) => `${x.padStart(2, '0')}:00`);
          return { de: de!, a: a! };
        })
      : [];
    const n = tramos.reduce((s, t) => s + ((Number(t.a.slice(0, 2)) - Number(t.de.slice(0, 2)) + 24) % 24), 0);
    return {
      dia: new Date(Date.UTC(2027, 0, 4 + i)).toISOString().slice(0, 10),
      ...{ tramos, horas: n, otras: 0, libres: n, motivo: h ? null : ('libra' as const) },
    };
  });
const mira = (d: Jornada[], ll: Parameters<typeof pegas>[1] = []) =>
  pegas(d, ll, DE_LA_LEY).map((x) => [x.dia, x.que, x.horas]);
const M = '6-14';

// Valores comprobados a mano con los límites de los artículos 34 y 37 del Estatuto de los Trabajadores.
describe('descansos entre turnos', () => {
  it('una semana normal de mañanas cumple', () => {
    expect(mira(dias(M, M, M, M, M, '', ''))).toEqual([]);
  });
  it('de tarde a mañana hay 8 horas, no 12', () => {
    // Acaba el martes a las 22:00 y empieza el miércoles a las 6:00.
    expect(mira(dias(M, '14-22', M, M, M, '', ''))).toEqual([['2027-01-06', 'descanso', 8]]);
  });
  it('la noche acaba al día siguiente', () => {
    // Del martes a las 6:00 al martes a las 14:00 van 8 horas.
    expect(mira(dias('22-6', '14-22', '', '', '', '', ''))).toEqual([['2027-01-05', 'descanso', 8]]);
  });
  it('un turno partido no es falta de descanso, pero 10 horas pasan de 9', () => {
    expect(mira(dias('8-14+16-20', '', '', '', '', '', ''))).toEqual([['2027-01-04', 'dia', 10]]);
  });
  it('siete días seguidos pasan de 40 horas y no dejan día y medio', () => {
    // 7 × 8 = 56 h. Del domingo a las 14:00 al lunes a las 6:00 van 16 h, igual que entre los demás días.
    expect(mira(dias(M, M, M, M, M, M, M, M, '', '', '', '', '', ''))).toEqual([
      ['2027-01-04', 'semana', 56],
      ['2027-01-04', 'descanso_semana', 16],
    ]);
  });
  it('una llamada de madrugada corta el descanso y suma horas', () => {
    // Lunes hasta las 14:00; le llaman el martes de 1:00 a 3:00; empieza a las 6:00. Lo más seguido son 11 h.
    expect(mira(dias(M, M, M, M, M, '', ''), [{ dia: '2027-01-05', de: '01:00', a: '03:00' }])).toEqual([
      ['2027-01-04', 'semana', 42],
      ['2027-01-05', 'dia', 10],
      ['2027-01-05', 'descanso', 11],
    ]);
  });
  it('quien está de vacaciones descansa', () => {
    const d = dias(M, M, M, M, M, M, M).map((x, i) => (i < 3 ? { ...x, libres: 0, motivo: 'no_esta' as const } : x));
    expect(mira(d)).toEqual([]);
  });
});
