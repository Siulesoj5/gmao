import { describe, expect, it } from 'vitest';
import { aLaVez, avance, desvio, escala, marcas, type Trabajo, ultimoDia } from '#lib/features/paradas/vista.ts';

const t = (id: number, mas: Partial<Trabajo> = {}) =>
  ({ id, horas: 4, inicio: 0, fin: 4, hasta: '2027-01-11 12:00', real_fin: null, asignado_id: 1, ...mas }) as Trabajo;

describe('paradas programadas', () => {
  it('coloca las barras y las recorta por los lados', () => {
    const e = escala('2027-01-11', '2027-01-12');
    expect(e.prevista({ desde: '2027-01-11 12:00', hasta: '2027-01-12 00:00' })).toEqual({ izquierda: 25, ancho: 25 });
    expect(e.prevista({ desde: '2027-01-12 12:00', hasta: '2027-01-20 00:00' })).toEqual({ izquierda: 75, ancho: 25 });
    expect(e.real({ real_inicio: null, real_fin: null })).toBeNull();
    expect(marcas('2027-01-01', '2027-01-20', 10)).toHaveLength(10);
    expect(marcas('2027-01-11', '2027-01-12')[1]).toEqual({ dia: '2027-01-12', izquierda: 50 });
    expect(ultimoDia({ hasta: '2027-01-10', trabajos: [t(1)] })).toBe('2027-01-11');
  });
  it('dice cuánto se separa de lo acordado', () => {
    const base = {
      ...{ id: 1, motivo: '', creado: '', creado_por: null },
      trabajos: [{ trabajo_id: 1, nombre: '', inicio: '2027-01-10 08:00', fin: '2027-01-10 12:00', horas: 4 }],
    };
    expect(desvio(t(1), base)).toEqual({ dias: 1, real: false });
    expect(desvio(t(2), base)).toBeNull();
    expect(desvio(t(1), undefined)).toBeNull();
  });
  it('avance por horas y personas con dos cosas a la vez', () => {
    expect(avance([t(1, { horas: 6, real_fin: 'x' }), t(2, { horas: 2 })])).toBe(75);
    expect(avance([t(1, { horas: 0, real_fin: 'x' }), t(2, { horas: 0 })])).toBe(50);
    expect(avance([])).toBe(0);
    const l = [
      t(1),
      t(2, { inicio: 3, fin: 7 }),
      t(3, { inicio: 4, fin: 8, asignado_id: 2 }),
      t(4, { inicio: 7, fin: 9 }),
    ];
    expect(aLaVez(l).map(([a, b]) => [a.id, b.id])).toEqual([[1, 2]]);
  });
});
