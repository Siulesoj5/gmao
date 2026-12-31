import { describe, expect, it } from 'vitest';
import { conPausas, prioridadSugerida } from '../../../apps/server/src/features/atencion/domain/politica.ts';
import {
  type Calendario,
  minutosDeHorario,
  sumarHorario,
} from '../../../apps/server/src/features/calendario/domain/calendario.ts';

const J = [{ de: '08:00', a: '16:00' }];
const k: Calendario = {
  ...{ zona: 'Europe/Madrid', semana: [J, J, J, J, J, [], []] },
  dias: [{ desde: '2027-01-06', hasta: '2027-01-06', nombre: 'Reyes', tramos: [] }],
};

describe('esperas que paran el plazo', () => {
  it('cuenta solo el horario del taller', () => {
    // Del viernes 8 a las 14:00 al lunes 11 a las 10:00, hora de la península: 2 h y 2 h.
    expect(minutosDeHorario(k, '2027-01-08 13:00:00', '2027-01-11 09:00:00')).toBe(240);
    // El 5 por la tarde, Reyes cerrado y el 7 una hora.
    expect(minutosDeHorario(k, '2027-01-05 18:00:00', '2027-01-07 08:00:00')).toBe(60);
    expect(minutosDeHorario(k, '2027-01-09 10:00:00', '2027-01-10 10:00:00')).toBe(0);
  });

  it('un turno de noche cuenta en los dos días', () => {
    const noche = [{ de: '22:00', a: '06:00' }];
    const n: Calendario = { zona: 'Europe/Madrid', semana: Array.from({ length: 7 }, () => noche), dias: [] };
    expect(minutosDeHorario(n, '2027-01-12 23:00:00', '2027-01-13 03:00:00')).toBe(240);
  });

  it('suma cada espera, y la que empieza ya tarde no cuenta', () => {
    const sumar = (v: string, desde: string, hasta: string) => sumarHorario(k, v, minutosDeHorario(k, desde, hasta));
    // Vencía el lunes 11 a las 11:00. Se esperó 4 h de taller: pasa a las 15:00.
    const espera = { desde: '2027-01-08 13:00:00', hasta: '2027-01-11 09:00:00' };
    expect(conPausas('2027-01-11 10:00:00', [espera], sumar)).toBe('2027-01-11 14:00:00');
    expect(conPausas('2027-01-08 10:00:00', [espera], sumar)).toBe('2027-01-08 10:00:00');
    expect(conPausas('2027-01-11 10:00:00', [], sumar)).toBe('2027-01-11 10:00:00');
  });

  it('la máquina crítica solo sube la prioridad', () => {
    const m = '1112122323343344';
    expect([prioridadSugerida(m, 4, 4, 2), prioridadSugerida(m, 1, 1, 2), prioridadSugerida(m, null, 1, 2)]).toEqual([
      ...[2, 1, null],
    ]);
  });
});
