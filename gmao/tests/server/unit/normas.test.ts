import { describe, expect, it } from 'vitest';
import { laQueVale, situacion, tocaMirar } from '../../../apps/server/src/features/normas/domain/norma.ts';

const v = (id: number, desde: string, aprobada: string | null = '2020-01-01') => ({ id, desde, aprobada });

describe('normas', () => {
  it('vale la aprobada que empezó más tarde; la siguiente espera a su día', () => {
    const vs = [v(1, '2010-01-01'), v(2, '2027-06-01'), v(3, '2015-01-01'), v(4, '2016-01-01', null)];
    expect(laQueVale(vs, '2027-05-31')!.id).toBe(3);
    expect(laQueVale(vs, '2027-06-01')!.id).toBe(2);
    expect(laQueVale(vs, '2009-12-31')).toBeNull();
    // Dos el mismo día: la corrección es la última que se escribió.
    expect(laQueVale([v(5, '2020-01-01'), v(6, '2020-01-01')], '2021-01-01')!.id).toBe(6);
  });

  it('cómo está', () => {
    expect(situacion(null, [], '2027-01-01')).toBe('sin_aprobar');
    expect(situacion(null, [v(1, '2027-02-01')], '2027-01-01')).toBe('por_empezar');
    expect(situacion('2027-01-01', [v(1, '2010-01-01')], '2026-12-31')).toBe('vale');
    expect(situacion('2027-01-01', [v(1, '2010-01-01')], '2027-01-01')).toBe('retirada');
  });

  it('toca mirarla desde la última vez, o desde que se apuntó', () => {
    expect(tocaMirar(null, '2026-03-10 08:00:00', 12)).toBe('2027-03-10');
    expect(tocaMirar('2027-01-15', '2026-03-10 08:00:00', 6)).toBe('2027-07-15');
  });
});
