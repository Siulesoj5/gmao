import { describe, expect, it } from 'vitest';
import {
  fraccionAnio,
  grupoPresupuesto,
  milesCorto,
  previsionCierre,
  propuesta,
} from '#lib/features/costes/resumen.ts';

describe('parte del año que ha pasado', () => {
  it('cuenta hasta hoy incluido', () => {
    // 2026 no es bisiesto: el 21 de diciembre es el día 355 de 365.
    expect(fraccionAnio(2026, '2026-12-21')).toBeCloseTo(355 / 365, 6);
    expect(fraccionAnio(2026, '2026-01-01')).toBeCloseTo(1 / 365, 6);
    expect(fraccionAnio(2025, '2026-12-21')).toBe(1);
    expect(fraccionAnio(2027, '2026-12-21')).toBe(0);
  });

  it('extrapola el gasto al cierre al mismo ritmo', () => {
    // 48 000 € con el 80 % del año pasado: 48 000 / 0,8 = 60 000 €.
    expect(previsionCierre(48_000, 0.8)).toBeCloseTo(60_000, 6);
    expect(previsionCierre(1000, 0)).toBeNull();
  });
});

describe('máquinas frente a su presupuesto', () => {
  it('se pasa, va cerca del límite si gasta más deprisa que el año, o va dentro', () => {
    // Con el 80 % del año pasado: 126 % se pasa, 91 % va cerca, 76 % va dentro.
    expect(grupoPresupuesto(6940, 5500, 0.8)).toBe('pasa');
    expect(grupoPresupuesto(4380, 4800, 0.8)).toBe('cerca');
    expect(grupoPresupuesto(3050, 4000, 0.8)).toBe('dentro');
    expect(grupoPresupuesto(3050, null, 0.8)).toBe('sin');
  });

  it('propone la media de los años con gasto, a la centena', () => {
    // (6454 + 7120) / 2 = 6787 → 6800; el año sin gasto no cuenta.
    expect(propuesta([6454, 0, 7120])).toBe(6800);
    expect(propuesta([0, 0])).toBeNull();
  });

  it('escribe los miles cortos para el eje', () => {
    expect(milesCorto(4300)).toBe('4,3 k€');
    expect(milesCorto(0)).toBe('0 €');
  });
});

describe('euros redondos', () => {
  it('quita los céntimos', async () => {
    const { eurosRedondos } = await import('#lib/ui/formato.ts');
    expect(eurosRedondos(14261.76).replace(/\s/g, ' ')).toBe('14.262 €');
    expect(eurosRedondos(null)).toBe('—');
  });
});
