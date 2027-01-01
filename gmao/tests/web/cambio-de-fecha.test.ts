import { describe, expect, it } from 'vitest';
import { consecuencias, pideMotivo } from '#lib/features/plan/cambio.ts';

const orden = (mas: object = {}) => ({
  ...{ id: 1, asignado_id: 7, fecha_programada: '2027-01-05', horas_estimadas: 5, limite: null, parada: null },
  ...mas,
});
const plan = {
  ordenes: [orden(), orden({ id: 2, fecha_programada: '2027-01-06', horas_estimadas: 4 })],
  personas: [
    {
      id: 7,
      nombre: 'Luis',
      dias: [
        { dia: '2027-01-06', libres: 8, motivo: null },
        { dia: '2027-01-07', libres: 8, motivo: null },
        { dia: '2027-01-08', libres: 0, motivo: 'libra' },
      ],
    },
  ],
};

describe('mover una orden', () => {
  it('dice lo que pasa', () => {
    expect(consecuencias(orden(), '2027-01-07', 7, plan)).toEqual([]);
    expect(consecuencias(orden(), '2027-01-06', 7, plan)).toEqual(['Luis tendría 9 h de trabajo y solo 8 h libres.']);
    expect(consecuencias(orden(), '2027-01-08', 7, plan)).toEqual(['Luis no trabaja ese día.']);
    expect(consecuencias(orden({ limite: '2027-01-06', parada: 'Enero' }), '2027-01-07', 7, plan)).toEqual([
      'Se pasa de plazo: tenía que estar hecha el 06/01/2027.',
      'Es un trabajo de la parada «Enero».',
    ]);
    expect(consecuencias(orden({ limite: '2027-01-06' }), null, null, plan)).toHaveLength(1);
    const espera = orden({ material_llega: '2027-01-07' });
    expect(consecuencias(espera, '2027-01-07', null, plan)).toEqual([]);
    expect(consecuencias(espera, '2027-01-06', null, plan)).toEqual(['El material no llega hasta el 07/01/2027.']);
  });

  it('pide el motivo si toca una semana acordada', () => {
    expect(pideMotivo(['2027-01-04'], '2027-01-10', null)).toBe(true);
    expect(pideMotivo(['2027-01-04'], null, '2027-01-04')).toBe(true);
    expect(pideMotivo(['2027-01-04'], '2027-01-11', null)).toBe(false);
    expect(pideMotivo([], '2027-01-05', '2027-01-06')).toBe(false);
  });
});
