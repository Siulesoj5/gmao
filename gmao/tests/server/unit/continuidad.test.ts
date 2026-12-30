import { describe, expect, it } from 'vitest';
import {
  comprobarPasos,
  evaluar,
  fechaHora,
  horasEntre,
} from '../../../apps/server/src/features/continuidad/domain/continuidad.ts';

describe('plan de continuidad', () => {
  it('mide las horas entre el inicio y el fin', () => {
    // De 10:00 a 13:30 van 3 h 30 min = 3,5 h; de 23:15 a 01:45 del día siguiente, 2,5 h.
    expect(horasEntre('2026-12-30 10:00:00', '2026-12-30 13:30:00')).toBe(3.5);
    expect(horasEntre('2026-12-30 23:15:00', '2026-12-31 01:45:00')).toBe(2.5);
    // 20 minutos son 0,33 h (redondeado a dos decimales).
    expect(horasEntre('2026-12-30 10:00:00', '2026-12-30 10:20:00')).toBe(0.33);
    expect(fechaHora('2026-12-30 10:00', 'Inicio')).toBe('2026-12-30 10:00:00');
    expect(() => fechaHora('30/12/2026', 'Inicio')).toThrow('AAAA-MM-DD');
    expect(() => fechaHora('2026-13-40 10:00', 'Inicio')).toThrow();
  });

  it('cumple si no se pierde ni se tarda más de lo previsto y los datos se pueden usar', () => {
    const objetivos = { rpo_horas: 24, rto_horas: 4 };
    expect(evaluar({ perdida_horas: 24, duracion_horas: 4, datos_utilizables: true }, objetivos)).toEqual({
      resultado: 'cumple',
      incumple: [],
    });
    expect(evaluar({ perdida_horas: 30, duracion_horas: 3.5, datos_utilizables: true }, objetivos)).toEqual({
      resultado: 'no_cumple',
      incumple: ['Se perderían 30 h de datos y el objetivo es 24 h'],
    });
    expect(evaluar({ perdida_horas: 1, duracion_horas: 5, datos_utilizables: false }, objetivos).incumple).toEqual([
      'Se tardó 5 h en recuperar y el objetivo es 4 h',
      'Los datos recuperados no se pueden usar',
    ]);
  });

  it('los pasos van en orden y dentro de la simulación', () => {
    const inicio = '2026-12-30 10:00:00';
    const fin = '2026-12-30 12:00:00';
    expect(
      comprobarPasos(
        [
          { paso: 'Avisar al responsable', hora: '2026-12-30 10:00', resultado: 'bien' },
          { paso: 'Restaurar', hora: '2026-12-30 11:30', resultado: 'mal', nota: 'Faltaba la clave' },
        ],
        inicio,
        fin,
      ),
    ).toEqual([
      { paso: 'Avisar al responsable', hora: '2026-12-30 10:00:00', resultado: 'bien', nota: '' },
      { paso: 'Restaurar', hora: '2026-12-30 11:30:00', resultado: 'mal', nota: 'Faltaba la clave' },
    ]);
    expect(() => comprobarPasos([], inicio, fin)).toThrow('de 1 a 50');
    expect(() =>
      comprobarPasos(
        [
          { paso: 'B', hora: '2026-12-30 11:00', resultado: 'bien' },
          { paso: 'A', hora: '2026-12-30 10:30', resultado: 'bien' },
        ],
        inicio,
        fin,
      ),
    ).toThrow('en orden');
    expect(() => comprobarPasos([{ paso: 'A', hora: '2026-12-30 12:01', resultado: 'bien' }], inicio, fin)).toThrow(
      'en orden',
    );
    expect(() => comprobarPasos([{ paso: ' ', hora: '2026-12-30 11:00', resultado: 'bien' }], inicio, fin)).toThrow(
      'falta qué se hizo',
    );
    expect(() => comprobarPasos([{ paso: 'A', hora: '2026-12-30 11:00', resultado: 'regular' }], inicio, fin)).toThrow(
      'bien, mal u omitido',
    );
  });
});
