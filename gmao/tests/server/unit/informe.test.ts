import { describe, expect, it } from 'vitest';
import { pasar, periodoDe, ultimoAcabado } from '../../../apps/server/src/features/informes/domain/informe.ts';

describe('periodos de un informe', () => {
  it('la semana va de lunes a domingo, también a caballo de dos años', () => {
    // El 1 de enero de 2027 es viernes.
    expect(periodoDe('semana', '2027-01-01')).toEqual({ desde: '2026-12-28', hasta: '2027-01-03' });
    expect(periodoDe('semana', '2027-01-03')).toEqual({ desde: '2026-12-28', hasta: '2027-01-03' });
    expect(periodoDe('semana', '2027-01-04').desde).toBe('2027-01-04');
  });
  it('mes, trimestre y año', () => {
    expect(periodoDe('mes', '2028-02-10')).toEqual({ desde: '2028-02-01', hasta: '2028-02-29' });
    expect(periodoDe('trimestre', '2026-12-31')).toEqual({ desde: '2026-10-01', hasta: '2026-12-31' });
    expect(periodoDe('trimestre', '2026-04-01')).toEqual({ desde: '2026-04-01', hasta: '2026-06-30' });
    expect(periodoDe('anio', '2026-07-01')).toEqual({ desde: '2026-01-01', hasta: '2026-12-31' });
  });
  it('el último que ha acabado no es el de hoy', () => {
    expect(ultimoAcabado('dia', '2027-01-01')).toEqual({ desde: '2026-12-31', hasta: '2026-12-31' });
    expect(ultimoAcabado('mes', '2027-01-31')).toEqual({ desde: '2026-12-01', hasta: '2026-12-31' });
    expect(ultimoAcabado('semana', '2027-01-03').hasta).toBe('2026-12-27');
  });
  it('se aprueba después de mandarlo a revisar, y lo aprueba otra persona si se pide', () => {
    const q = { esAutor: true, otraPersona: false };
    expect(() => pasar('borrador', 'aprobar', q)).toThrow();
    expect(pasar('borrador', 'revisar', q)).toBe('revision');
    expect(pasar('revision', 'aprobar', q)).toBe('aprobado');
    expect(() => pasar('revision', 'aprobar', { ...q, otraPersona: true })).toThrow('otra persona');
    expect(pasar('revision', 'aprobar', { esAutor: false, otraPersona: true })).toBe('aprobado');
  });
});
