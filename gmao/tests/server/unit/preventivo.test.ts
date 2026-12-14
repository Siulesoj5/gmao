import { describe, expect, it } from 'vitest';
import {
  camposPlan,
  proxima,
  sumarDias,
  vencido,
} from '../../../apps/server/src/features/preventivo/domain/vencimiento.ts';

describe('sumarDias', () => {
  it('cambia de mes (2027 no es bisiesto: del 27 de febrero + 2 días al 1 de marzo)', () => {
    expect(sumarDias('2027-02-27', 2)).toBe('2027-03-01');
  });
  it('respeta los años bisiestos', () => {
    expect(sumarDias('2028-02-28', 1)).toBe('2028-02-29');
  });
  it('no le afecta el cambio de hora de marzo', () => {
    expect(sumarDias('2027-03-27', 1)).toBe('2027-03-28');
  });
});

describe('vencimiento de un plan', () => {
  const porDias = {
    frecuencia_tipo: 'dias',
    frecuencia_valor: 30,
    ultima_fecha: '2027-01-01',
    ultimas_horas: 0,
  } as const;
  const porHoras = {
    frecuencia_tipo: 'horas',
    frecuencia_valor: 250,
    ultima_fecha: '2027-01-01',
    ultimas_horas: 120,
  } as const;

  it('por calendario: la próxima es 30 días después y toca ese mismo día', () => {
    expect(proxima(porDias)).toEqual({ fecha: '2027-01-31', horas: null });
    expect(vencido(porDias, 0, '2027-01-30')).toBe(false);
    expect(vencido(porDias, 0, '2027-01-31')).toBe(true);
  });

  it('por uso: 120 h + 250 h = 370 h de máquina', () => {
    expect(proxima(porHoras)).toEqual({ fecha: null, horas: 370 });
    expect(vencido(porHoras, 369.9, '2030-01-01')).toBe(false);
    expect(vencido(porHoras, 370, '2027-01-01')).toBe(true);
  });
});

describe('camposPlan', () => {
  it('pide título y frecuencia', () => {
    expect(() => camposPlan({ frecuencia_tipo: 'dias', frecuencia_valor: 30 })).toThrow('título');
    expect(() => camposPlan({ titulo: 'Engrase', frecuencia_tipo: 'dias' })).toThrow('frecuencia');
  });
  it('no acepta frecuencias fuera de rango ni tipos desconocidos', () => {
    expect(() => camposPlan({ titulo: 'x', frecuencia_tipo: 'dias', frecuencia_valor: 0 })).toThrow();
    expect(() => camposPlan({ titulo: 'x', frecuencia_tipo: 'semanas', frecuencia_valor: 1 })).toThrow();
  });
});
