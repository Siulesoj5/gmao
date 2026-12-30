import { describe, expect, it } from 'vitest';
import {
  comprobarFechas,
  leerEnlace,
  situacion,
  vale,
} from '../../../apps/server/src/features/documentos/domain/documento.ts';

const rev = (vigor_desde: string | null, vigor_hasta: string | null = null, caduca: string | null = null) => ({
  estado: vigor_desde ? ('publicada' as const) : ('borrador' as const),
  vigor_desde,
  vigor_hasta,
  caduca,
});

describe('vigencia de los documentos', () => {
  it('el día del cambio solo vale la nueva', () => {
    const vieja = rev('2027-01-01', '2027-03-01');
    const nueva = rev('2027-03-01');
    const quien = (dia: string) => [vieja, nueva].map((r) => vale(r, dia));
    expect(quien('2026-12-31')).toEqual([false, false]);
    expect(quien('2027-02-28')).toEqual([true, false]);
    expect(quien('2027-03-01')).toEqual([false, true]);
  });

  it('dice cómo está, y lo que vale manda sobre lo que se prepara', () => {
    const d = { retirado: null };
    expect(situacion(d, [rev(null)], '2027-01-01')).toBe('borrador');
    expect(situacion(d, [rev('2027-02-01')], '2027-01-01')).toBe('programado');
    expect(situacion(d, [rev(null), rev('2027-01-01')], '2027-01-01')).toBe('vigente');
    // El día en que caduca todavía vale; al siguiente, no.
    expect(situacion(d, [rev('2027-01-01', null, '2027-01-31')], '2027-01-31')).toBe('vigente');
    expect(situacion(d, [rev('2027-01-01', null, '2027-01-31')], '2027-02-01')).toBe('caducado');
    expect(situacion({ retirado: 'x' }, [rev('2027-01-01', '2027-01-05')], '2027-01-05')).toBe('retirado');
  });

  it('las fechas de aprobación no se solapan ni van hacia atrás', () => {
    const f = (vigor_desde: string, revisar: string | null = null) => ({ vigor_desde, revisar, caduca: null });
    const futura = { numero: 2, vigor_desde: '2027-02-01' };
    expect(() => comprobarFechas(f('2026-12-31'), null, '2027-01-01')).toThrow('pasada');
    expect(() => comprobarFechas(f('2027-01-01', '2027-01-01'), null, '2027-01-01')).toThrow('próxima revisión');
    expect(() => comprobarFechas(f('2027-02-01'), futura, '2027-01-01')).toThrow('revisión 2');
    expect(() => comprobarFechas(f('2027-02-02'), futura, '2027-01-01')).not.toThrow();
  });

  it('solo admite enlaces https', () => {
    expect(leerEnlace(' https://ejemplo.org/m.pdf ')).toBe('https://ejemplo.org/m.pdf');
    for (const malo of ['http://ejemplo.org', 'javascript:alert(1)', 'manual'])
      expect(() => leerEnlace(malo)).toThrow();
  });
});
