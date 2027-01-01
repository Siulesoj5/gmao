import { describe, expect, it } from 'vitest';
import {
  acuerdoQueVale,
  diaEn,
  lunesDe,
  porcentaje,
  queFalta,
  resultado,
} from '../../../apps/server/src/features/plan/domain/semana.ts';

describe('semana acordada', () => {
  it('el lunes de cada día, también en domingo y al cambiar de año', () => {
    expect(['2027-01-04', '2027-01-06', '2027-01-10', '2027-01-01'].map(lunesDe)).toEqual([
      ...['2027-01-04', '2027-01-04', '2027-01-04', '2026-12-28'],
    ]);
  });

  it('el día es el del reloj del centro', () => {
    // Domingo a las 23:30 UTC ya es lunes en Madrid, pero no en Canarias (en invierno va con la hora UTC).
    expect(diaEn('Europe/Madrid', '2027-01-10 23:30:00')).toBe('2027-01-11');
    expect(diaEn('Atlantic/Canary', '2027-01-10 23:30:00')).toBe('2027-01-10');
  });

  it('se mide con lo que valía al empezar', () => {
    const a = (id: number, dia: string) => ({ id, dia });
    expect(acuerdoQueVale([], '2027-01-04')).toBeUndefined();
    expect(acuerdoQueVale([a(1, '2026-12-30'), a(2, '2027-01-02'), a(3, '2027-01-06')], '2027-01-04')?.id).toBe(2);
    expect(acuerdoQueVale([a(1, '2027-01-04'), a(2, '2027-01-06')], '2027-01-04')?.id).toBe(1);
  });

  it('cómo acaba cada orden', () => {
    const r = (estado: 'cerrada' | 'terminada' | 'cancelada' | 'en_curso', fin: string | null) =>
      resultado({ estado, fin }, '2027-01-10');
    expect(r('cerrada', '2027-01-10')).toBe('hecha');
    expect(r('terminada', '2027-01-11')).toBe('tarde');
    expect(r('cancelada', null)).toBe('cancelada');
    expect(r('en_curso', '2027-01-08')).toBe('pendiente');
    expect([porcentaje(2, 3), porcentaje(0, 4), porcentaje(0, 0)]).toEqual([67, 0, null]);
  });

  it('qué le falta', () => {
    const o = {
      ...{ estado: 'asignada', asignado_id: 1, horas_estimadas: 2, permiso: '', permiso_autorizado: null },
      ...{ sin_gasto: false, sin_material: 0, frenos: 0, frenos_seguridad: 0, sin_visita: 0, sin_habilitar: false },
    };
    expect(queFalta(o)).toEqual([]);
    expect(queFalta({ ...o, asignado_id: null, horas_estimadas: null, permiso: 'altura' })).toEqual([
      ...['persona', 'horas', 'permiso'],
    ]);
    expect(queFalta({ ...o, sin_gasto: true, sin_material: 2, frenos: 1 })).toEqual(['gasto', 'material', 'freno']);
    expect(queFalta({ ...o, estado: 'en_curso', sin_gasto: true })).toEqual([]);
    expect(queFalta({ ...o, frenos: 1, frenos_seguridad: 1 })).toEqual(['seguridad']);
    expect(queFalta({ ...o, frenos: 2, frenos_seguridad: 1, sin_visita: 1, sin_habilitar: true })).toEqual([
      ...['habilitacion', 'seguridad', 'visita', 'freno'],
    ]);
  });
});
