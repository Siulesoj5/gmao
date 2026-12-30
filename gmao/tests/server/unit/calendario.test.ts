import { describe, expect, it } from 'vitest';
import {
  type Calendario,
  leerCalendario,
  sumarHorario,
} from '../../../apps/server/src/features/calendario/domain/calendario.ts';

/** De lunes a viernes, de 8 a 16. Todo comprobado a mano; en invierno la península va una hora por delante de UTC. */
const J = [{ de: '08:00', a: '16:00' }];
const cal = (mas: Partial<Calendario> = {}): Calendario => ({
  zona: 'Europe/Madrid',
  semana: [J, J, J, J, J, [], []],
  dias: [],
  ...mas,
});
const h = (n: number) => n * 60;

describe('sumar horas del horario del taller', () => {
  it('dentro de un día y al día siguiente', () => {
    // Miércoles 2 de diciembre de 2026, 10:00 en la península.
    expect(sumarHorario(cal(), '2026-12-02 09:00:00', h(2))).toBe('2026-12-02 11:00:00');
    // Quedan 6 h el miércoles y 2 el jueves: a las 10:00.
    expect(sumarHorario(cal(), '2026-12-02 09:00:00', h(8))).toBe('2026-12-03 09:00:00');
    // Justo hasta el cierre: vence al cerrar, no al abrir el día siguiente.
    expect(sumarHorario(cal(), '2026-12-02 09:00:00', h(6))).toBe('2026-12-02 15:00:00');
  });

  it('un aviso del viernes por la noche empieza a contar el lunes, y los festivos no cuentan', () => {
    expect(sumarHorario(cal(), '2026-12-04 21:00:00', h(4))).toBe('2026-12-07 11:00:00');
    const dias = [{ desde: '2026-12-07', hasta: '2026-12-08', nombre: 'Puente', tramos: [] }];
    expect(sumarHorario(cal({ dias }), '2026-12-04 21:00:00', h(4))).toBe('2026-12-09 11:00:00');
    // El día 7 se abre de 8 a 10: dos horas ese día y dos el 9, que el 8 sigue cerrado.
    const media = { desde: '2026-12-07', hasta: '2026-12-07', nombre: 'Media', tramos: [{ de: '08:00', a: '10:00' }] };
    expect(sumarHorario(cal({ dias: [...dias, media] }), '2026-12-04 21:00:00', h(4))).toBe('2026-12-09 09:00:00');
  });

  it('un turno de noche sigue al día siguiente', () => {
    const N = [{ de: '22:00', a: '06:00' }];
    const c = cal({ semana: [N, N, N, N, N, [], []] });
    // Sábado 5 a las 02:00: sigue abierto el turno del viernes. Quedan 4 h, y la quinta es el lunes a las 23:00.
    expect(sumarHorario(c, '2026-12-05 01:00:00', h(3))).toBe('2026-12-05 04:00:00');
    expect(sumarHorario(c, '2026-12-05 01:00:00', h(5))).toBe('2026-12-07 22:00:00');
  });

  it('los cambios de hora y Canarias', () => {
    // El 29 de marzo de 2026 se adelanta el reloj: el lunes 30 las 8:00 son las 6:00 UTC.
    expect(sumarHorario(cal(), '2026-03-27 15:00:00', h(1))).toBe('2026-03-30 07:00:00');
    // Abierto siempre: 24 h son 24 h, también el día que solo tiene 23.
    const T = [{ de: '00:00', a: '00:00' }];
    const siempre = cal({ semana: [T, T, T, T, T, T, T] });
    expect(sumarHorario(siempre, '2026-03-28 12:00:00', h(24))).toBe('2026-03-29 12:00:00');
    expect(sumarHorario(cal({ zona: 'Atlantic/Canary' }), '2026-12-02 07:00:00', h(1))).toBe('2026-12-02 09:00:00');
  });
});

describe('leer un horario', () => {
  const b = (semana: unknown, dias: unknown = []) => ({ zona: 'Europe/Madrid', semana, dias });
  const S = [J, J, J, J, J, [], []];
  it('rechaza lo que no se puede usar', () => {
    expect(() => leerCalendario(b([J]))).toThrow('siete días');
    expect(() => leerCalendario(b(S.map(() => [])))).toThrow('algún día');
    expect(() => leerCalendario(b([[...J, { de: '15:00', a: '18:00' }], ...S.slice(1)]))).toThrow('se pisan');
    expect(() => leerCalendario(b([[{ de: '8', a: '16:00' }], ...S.slice(1)]))).toThrow('escribe las horas');
    expect(() => leerCalendario(b(S, [{ nombre: 'X', desde: '2026-02-02', hasta: '2026-02-01' }]))).toThrow('antes');
  });
  it('un día suelto acaba donde empieza', () => {
    expect(leerCalendario(b(S, [{ nombre: 'Patrón', desde: '2027-05-03', hasta: '', tramos: [] }])).dias).toEqual([
      { nombre: 'Patrón', desde: '2027-05-03', hasta: '2027-05-03', tramos: [] },
    ]);
  });
});
