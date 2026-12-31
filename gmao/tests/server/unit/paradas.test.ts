import { describe, expect, it } from 'vitest';
import {
  calcular,
  type Dependencia,
  horasQueCaben,
  momento,
  ordenar,
  type Relacion,
} from '../../../apps/server/src/features/paradas/domain/red.ts';

const t = (id: number, horas: number, mas = {}) => ({
  id,
  horas,
  optimista: null,
  pesimista: null,
  no_antes: 0,
  ...mas,
});
const d = (antes_id: number, despues_id: number, tipo: Relacion = 'FC', desfase = 0): Dependencia => ({
  ...{ antes_id, despues_id, tipo, desfase },
});

describe('camino crítico de una parada', () => {
  // Hecho a mano. 1 (3 h), después 2 (4 h) y 3 (2 h); 4 (5 h) tras 2 y 3; 5 (1 h) tras 3.
  // Camino más largo: 1, 2, 4 = 12 h. El 3 puede empezar en 3 y como muy tarde en 5; el 5, en 5 y en 11.
  it('fechas, holgura total y holgura libre', () => {
    const r = calcular([t(1, 3), t(2, 4), t(3, 2), t(4, 5), t(5, 1)], [d(1, 2), d(1, 3), d(2, 4), d(3, 4), d(3, 5)])!;
    expect(r.total).toBe(12);
    expect(r.por.get(1)).toEqual({ inicio: 0, fin: 3, holgura: 0, holgura_libre: 0, critico: true });
    expect(r.por.get(2)).toMatchObject({ inicio: 3, fin: 7, critico: true });
    expect(r.por.get(3)).toEqual({ inicio: 3, fin: 5, holgura: 2, holgura_libre: 0, critico: false });
    expect(r.por.get(4)).toMatchObject({ inicio: 7, fin: 12, critico: true });
    expect(r.por.get(5)).toEqual({ inicio: 5, fin: 6, holgura: 6, holgura_libre: 6, critico: false });
  });

  // 1 dura 5 h. El 2 (4 h) empieza 2 h después de empezar el 1: de 2 a 6. El 3 (2 h) acaba 1 h después de acabar el 1:
  // de 4 a 6. El 4 (2 h) acaba 3 h después de empezar el 1: de 1 a 3, y puede esperar hasta acabar en 6.
  it('las otras tres relaciones, con horas de por medio', () => {
    const r = calcular([t(1, 5), t(2, 4), t(3, 2), t(4, 2)], [d(1, 2, 'CC', 2), d(1, 3, 'FF', 1), d(1, 4, 'CF', 3)])!;
    expect(r.total).toBe(6);
    expect(r.por.get(1)).toMatchObject({ inicio: 0, holgura: 0 });
    expect(r.por.get(2)).toMatchObject({ inicio: 2, fin: 6, holgura: 0 });
    expect(r.por.get(3)).toMatchObject({ inicio: 4, fin: 6, holgura: 0 });
    expect(r.por.get(4)).toMatchObject({ inicio: 1, fin: 3, holgura: 3, holgura_libre: 3 });
  });

  // PERT: (2 + 4·5 + 14) / 6 = 6 h; varianza ((14 − 2) / 6)² = 4; desviación 2 h.
  it('lo que no se sabe cuánto lleva', () => {
    const r = calcular([t(1, 5, { optimista: 2, pesimista: 14 }), t(2, 3)], [d(1, 2)])!;
    expect(r).toMatchObject({ total: 9, desviacion: 2 });
    // Dos caminos críticos a la vez: no se da una desviación que no sería cierta.
    expect(calcular([t(1, 5, { optimista: 2, pesimista: 14 }), t(2, 6)], [])!.desviacion).toBeNull();
  });

  it('respeta «no antes de», admite hitos y no admite vueltas', () => {
    const r = calcular([t(1, 2, { no_antes: 4 }), t(2, 0)], [d(1, 2)])!;
    expect(r.por.get(2)).toMatchObject({ inicio: 6, fin: 6, critico: true });
    expect(ordenar([1, 2, 3], [d(1, 2), d(2, 3), d(3, 1)])).toBeNull();
    expect(calcular([], [])).toMatchObject({ total: 0, desviacion: null });
  });
});

describe('de horas de trabajo a día y hora', () => {
  // El 8 de enero de 2027 es viernes.
  const h = { desde: '2027-01-08', hora: '08:00', horas_dia: 8, fines_de_semana: false };
  it('se salta el fin de semana, y lo que acaba con la jornada acaba ese día', () => {
    expect(momento(0, h)).toBe('2027-01-08 08:00');
    expect(momento(8, h, true)).toBe('2027-01-08 16:00');
    expect(momento(8, h)).toBe('2027-01-11 08:00');
    expect(momento(10.5, h)).toBe('2027-01-11 10:30');
    expect(momento(8, { ...h, fines_de_semana: true })).toBe('2027-01-09 08:00');
    expect(momento(0, { ...h, desde: '2027-01-09' })).toBe('2027-01-11 08:00');
    expect(momento(20, { ...h, hora: '22:00', horas_dia: 24, fines_de_semana: true })).toBe('2027-01-09 18:00');
  });
  it('cuántas horas caben', () => {
    expect(horasQueCaben(h, '2027-01-12')).toBe(24);
    expect(horasQueCaben({ ...h, fines_de_semana: true }, '2027-01-12')).toBe(40);
  });
});
