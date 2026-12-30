import { describe, expect, it } from 'vitest';
import { horasSemana, resumen } from '#lib/features/turnos/vista.ts';

describe('un turno, en pantalla', () => {
  const m = [{ de: '06:00', a: '14:00' }];
  const semana = [m, m, m, m, m, [{ de: '08:00', a: '13:00' }], []];
  it('junta los días seguidos con las mismas horas', () => {
    expect(resumen(semana)).toBe('Lunes a viernes: 06:00 a 14:00. Sábado: 08:00 a 13:00');
    expect(resumen([m, [], m, [], [], [], []])).toBe('Lunes: 06:00 a 14:00. Miércoles: 06:00 a 14:00');
  });
  it('suma las horas sin los descansos, también de noche', () => {
    expect(horasSemana(semana, 30)).toBe(42);
    expect(horasSemana([[{ de: '22:00', a: '06:00' }], [], [], [], [], [], []], 0)).toBe(8);
  });
});
