import { describe, expect, it } from 'vitest';
import type { Calendario } from '../../../apps/server/src/features/calendario/domain/calendario.ts';
import {
  jornada,
  leerSemanas,
  type Persona,
  semanaDelTurno,
} from '../../../apps/server/src/features/turnos/domain/jornada.ts';

// El 1 de marzo de 2027 es lunes.
const tramo = (de: string, a: string) => [{ de, a }];
const laborable = (t: { de: string; a: string }[]) => Array.from({ length: 7 }, (_, i) => (i < 5 ? t : []));
const manana = laborable(tramo('06:00', '14:00'));
const noche = laborable(tramo('22:00', '06:00'));
const turno = {
  ...{ desde: '2027-03-01', hasta: null, semana: 0, semanas: [manana, noche], pausa_min: 30, festivos: 1 },
};
const persona = (x: Partial<Persona> = {}): Persona => ({
  ...{ horas_semana: 40, turnos: [turno], cambios: [], ausencias: [] },
  ...x,
});
const taller: Calendario = {
  ...{ zona: 'Europe/Madrid', semana: laborable(tramo('08:00', '16:00')) },
  dias: [
    { desde: '2027-03-19', hasta: '2027-03-19', nombre: 'San José', tramos: [] },
    { desde: '2027-03-24', hasta: '2027-03-24', nombre: 'Víspera', tramos: tramo('08:00', '13:00') },
  ],
};

describe('horas de cada persona', () => {
  it('el turno rota cada lunes y vuelve a empezar, aunque se pusiera a mitad de semana', () => {
    const t = { ...turno, desde: '2027-03-03' };
    expect(['2027-03-07', '2027-03-08', '2027-03-14', '2027-03-15'].map((d) => semanaDelTurno(t, d))).toEqual([
      0, 1, 1, 0,
    ]);
    expect(semanaDelTurno({ ...t, semana: 1 }, '2027-03-08')).toBe(0);
    // Con el cambio de hora del 28 de marzo por medio.
    expect(semanaDelTurno(t, '2027-03-29')).toBe(0);
  });

  it('una noche cuenta entera el día en que empieza, sin el descanso', () => {
    expect(jornada(persona(), taller, '2027-03-08')).toMatchObject({ horas: 8, libres: 7.5, motivo: null });
    expect(jornada(persona(), taller, '2027-03-13')).toMatchObject({ horas: 0, libres: 0, motivo: 'libra' });
  });

  it('en festivo no se trabaja, salvo en los turnos que no paran', () => {
    expect(jornada(persona(), taller, '2027-03-19').motivo).toBe('cerrado');
    const sigue = persona({ turnos: [{ ...turno, festivos: 0 }] });
    expect(jornada(sigue, taller, '2027-03-19').libres).toBe(7.5);
  });

  it('manda el cambio de ese día, y la ausencia deja a cero lo que se puede contar', () => {
    const cambios = [{ dia: '2027-03-19', tramos: tramo('08:00', '12:00') }];
    expect(jornada(persona({ cambios }), taller, '2027-03-19')).toMatchObject({ horas: 4, libres: 3.5 });
    const ausencias = [{ desde: '2027-03-01', hasta: '2027-03-02' }];
    expect(jornada(persona({ ausencias }), taller, '2027-03-02')).toMatchObject({
      ...{ horas: 8, libres: 0, motivo: 'no_esta' },
    });
    expect(jornada(persona({ ausencias }), taller, '2027-03-03').libres).toBe(7.5);
  });

  it('sin turno, sus horas a la semana de lunes a viernes, sin pasarse de lo que abre el taller', () => {
    const p = persona({ turnos: [{ ...turno, hasta: '2027-03-02' }], horas_semana: 37.5 });
    const libres = (d: string) => jornada(p, taller, d).libres;
    expect([libres('2027-03-03'), libres('2027-03-06'), libres('2027-03-19'), libres('2027-03-24')]).toEqual([
      7.5, 0, 0, 5,
    ]);
    expect(jornada(p, null, '2027-03-19').libres).toBe(7.5);
  });

  it('no vale un turno sin horas, con días de menos o con tramos que se pisan', () => {
    expect(() => leerSemanas([Array.from({ length: 7 }, () => [])])).toThrow('Pon las horas');
    expect(() => leerSemanas([[[]]])).toThrow('siete días');
    const pisan = laborable([...tramo('06:00', '14:00'), ...tramo('13:00', '15:00')]);
    expect(() => leerSemanas([pisan])).toThrow('se pisan');
  });
});
