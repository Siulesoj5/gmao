import { describe, expect, it } from 'vitest';
import {
  acumular,
  fraccionAnio,
  grupoPresupuesto,
  milesCorto,
  pasoRedondo,
  previsionCierre,
  propuesta,
  separarEtiquetas,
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
    // 1200 € son una cuota anual ya pagada: (3000 − 1200) / 0,5 = 3600, más 1200 pagados y 300 que faltan = 5100.
    expect(previsionCierre(3000, 0.5, { pagadas: 1200, faltan: 300 })).toBeCloseTo(5100, 6);
    // Una inversión no se repite: (10 000 − 9000) / 0,5 = 2000, más 9000 = 11 000.
    expect(previsionCierre(10_000, 0.5, { inversion: 9000 })).toBeCloseTo(11_000, 6);
    // Con 15 días de enero todavía no se dice nada.
    expect(previsionCierre(9000, 15 / 365)).toBeNull();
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

describe('gráfica del acumulado', () => {
  it('acumula mes a mes sin arrastrar decimales', () => {
    expect(acumular([123.12, 295.47, 0, 0.1, 0.2])).toEqual([123.12, 418.59, 418.59, 418.69, 418.89]);
  });

  it('el eje sube a un paso redondo', () => {
    // 14 704 / 4 = 3676 → 5000 (eje hasta 20 000); 6368 / 3 = 2122,7 → 2500; 900 / 3 = 300 → 500.
    expect(pasoRedondo(14_704, 4)).toBe(5000);
    expect(pasoRedondo(6368, 3)).toBe(2500);
    expect(pasoRedondo(900, 3)).toBe(500);
    expect(pasoRedondo(0, 4)).toBe(0.25);
  });

  it('las etiquetas del final no se pisan', () => {
    // 100 y 106 están a menos de 16: la de abajo baja a 116; la de 300 queda igual.
    expect(separarEtiquetas([106, 300, 100], 16)).toEqual([116, 300, 100]);
  });
});
