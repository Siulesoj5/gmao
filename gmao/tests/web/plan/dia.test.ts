import { describe, expect, it } from 'vitest';
import { colocar, posicionAhora, reloj } from '#lib/features/plan/dia.ts';

describe('línea de tiempo de un día', () => {
  it('coloca primero las urgentes y deja el hueco libre al final', () => {
    // Jornada de 8 h: urgente de 3 h, normal de 2 h y una sin estimar (cuenta 1 h en la línea, 0 en las ocupadas).
    const r = colocar(
      [
        { id: 5, prioridad: 3, horas_estimadas: 2 },
        { id: 9, prioridad: 1, horas_estimadas: 3 },
        { id: 7, prioridad: 3, horas_estimadas: null },
      ],
      8,
    );
    expect(r.tramos.map((t) => [t.orden.id, t.desde, t.horas])).toEqual([
      [9, 0, 3],
      [5, 3, 2],
      [7, 5, 1],
    ]);
    expect(r.ocupadas).toBe(5);
    expect(r.libre).toBe(2); // 8 − (3 + 2 + 1)
  });

  it('sin hueco libre si se pasa de la jornada', () => {
    expect(colocar([{ id: 1, prioridad: 2, horas_estimadas: 10 }], 8).libre).toBe(0);
  });

  it('dice la hora del reloj y dónde va «ahora»', () => {
    expect(reloj(7, 0)).toBe('7:00');
    expect(reloj(7, 6.5)).toBe('13:30');
    // 9:30 en una jornada de 7:00 a 15:00: 2,5 de 8 h = 31,25 % → 31,3.
    expect(posicionAhora(9.5, 7, 8)).toBe(31.3);
    expect(posicionAhora(6, 7, 8)).toBeNull();
    expect(posicionAhora(16, 7, 8)).toBeNull();
  });
});
