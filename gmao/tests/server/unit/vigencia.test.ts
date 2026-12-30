import { describe, expect, it } from 'vitest';
import {
  avisarDesde,
  cubre,
  cuotaAnual,
  periodo,
  situacion,
  type Vigencia,
} from '../../../apps/server/src/features/coberturas/domain/vigencia.ts';

const anual: Vigencia = {
  ...{ estado: 'vigente', desde: '2026-03-01', hasta: '2027-02-28', renueva_meses: null },
  ...{ preaviso_dias: 60, max_intervenciones: null },
};

describe('hasta cuándo cubre', () => {
  it('sin renovación, se acaba', () => {
    expect(periodo(anual, '2028-01-01')).toEqual({ desde: '2026-03-01', vence: '2027-02-28' });
    expect(situacion(anual, 0, '2027-02-28')).toBe('por_vencer');
    expect(situacion(anual, 0, '2027-03-01')).toBe('vencida');
    expect(situacion(anual, 0, '2026-02-28')).toBe('sin_empezar');
  });
  it('si se renueva, empieza otro periodo al día siguiente', () => {
    const v = { ...anual, renueva_meses: 12 };
    expect(periodo(v, '2027-02-28')).toEqual({ desde: '2026-03-01', vence: '2027-02-28' });
    expect(periodo(v, '2027-03-01')).toEqual({ desde: '2027-03-01', vence: '2028-02-28' });
    // Terminado, ya no.
    expect(periodo({ ...v, estado: 'terminada' }, '2028-01-01').vence).toBe('2027-02-28');
  });
  it('uno mensual que acaba el 31 sigue acabando a fin de mes', () => {
    const v = { ...anual, desde: '2027-01-01', hasta: '2027-01-31', renueva_meses: 1 };
    expect(periodo(v, '2027-02-10')).toEqual({ desde: '2027-02-01', vence: '2027-02-28' });
    expect(periodo(v, '2027-03-10')).toEqual({ desde: '2027-03-01', vence: '2027-03-31' });
  });
  it('avisa con el preaviso y 30 días más', () => {
    // 90 días antes del 28 de febrero: 28 de febrero, 31 de enero, 31 de diciembre quedan en el 30 de noviembre.
    expect(avisarDesde(anual, '2026-06-01')).toBe('2026-11-30');
    expect(situacion(anual, 0, '2026-11-29')).toBe('vigente');
    expect(situacion(anual, 0, '2026-11-30')).toBe('por_vencer');
    expect(avisarDesde({ ...anual, hasta: null }, '2026-06-01')).toBeNull();
  });
});

it('deja de cubrir al gastar las intervenciones o pasar de las horas', () => {
  const v = { ...anual, max_intervenciones: 4 };
  expect(situacion(v, 3, '2026-06-01')).toBe('vigente');
  expect(situacion(v, 4, '2026-06-01')).toBe('agotada');
  expect(cubre('vigente', 2000, 2000)).toBe(true);
  expect(cubre('por_vencer', 2001, 2000)).toBe(false);
  expect(cubre('agotada', 0, null)).toBe(false);
  expect(situacion({ ...v, estado: 'suspendida' }, 0, '2026-06-01')).toBe('suspendida');
});

it('las cuotas de un año', () => {
  expect(cuotaAnual(150.5, 'mes')).toBe(1806);
  expect(cuotaAnual(300, 'trimestre')).toBe(1200);
  expect(cuotaAnual(900, 'unica')).toBe(0);
  expect(cuotaAnual(null, null)).toBe(0);
});
