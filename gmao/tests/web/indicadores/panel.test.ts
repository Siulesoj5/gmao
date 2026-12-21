import { describe, expect, it } from 'vitest';
import { chispa, cumple, mesesEntre, periodoAnterior, rangoPeriodo } from '#lib/features/indicadores/panel.ts';

describe('periodo de los indicadores', () => {
  it('los últimos 12 y 3 meses cuentan el mes actual entero; el año, desde el 1 de enero', () => {
    expect(rangoPeriodo('12m', '2026-12-21')).toEqual({ desde: '2026-01-01', hasta: '2026-12-21' });
    expect(rangoPeriodo('3m', '2026-12-21')).toEqual({ desde: '2026-10-01', hasta: '2026-12-21' });
    expect(rangoPeriodo('3m', '2026-02-10')).toEqual({ desde: '2025-12-01', hasta: '2026-02-10' });
    expect(rangoPeriodo('anio', '2026-12-21')).toEqual({ desde: '2026-01-01', hasta: '2026-12-21' });
  });

  it('el anterior dura lo mismo y acaba el día antes', () => {
    // Del 1 de enero al 21 de diciembre van 354 días; el anterior acaba el 31-12-2025 y empieza 354 antes, el 11-1.
    expect(periodoAnterior({ desde: '2026-01-01', hasta: '2026-12-21' })).toEqual({
      desde: '2025-01-11',
      hasta: '2025-12-31',
    });
  });

  it('los meses del periodo, recortados por los dos lados', () => {
    expect(mesesEntre('2026-10-15', '2026-12-21')).toEqual([
      { clave: '2026-10', etiqueta: 'oct', desde: '2026-10-15', hasta: '2026-10-31' },
      { clave: '2026-11', etiqueta: 'nov', desde: '2026-11-01', hasta: '2026-11-30' },
      { clave: '2026-12', etiqueta: 'dic', desde: '2026-12-01', hasta: '2026-12-21' },
    ]);
    expect(mesesEntre('2023-01-01', '2026-12-31')).toHaveLength(24);
  });
});

describe('tendencia y objetivos', () => {
  it('la línea va del mínimo abajo al máximo arriba y salta los meses sin dato', () => {
    // Tres meses en 10 de ancho: x = 0, 5, 10. El 1 abajo (y = 4) y el 3 arriba (y = 0).
    expect(chispa([1, null, 3], 10, 4)).toBe('M0,4L10,0');
    expect(chispa([2, 2], 10, 4)).toBe('M0,2L10,2');
    expect(chispa([5], 10, 4)).toBe('');
  });

  it('cumple según hacia dónde es bueno', () => {
    expect(cumple(97.9, 97, true)).toBe(true);
    expect(cumple(58, 65, true)).toBe(false);
    expect(cumple(3.4, 4, false)).toBe(true);
    expect(cumple(null, 4, false)).toBe(null);
  });
});
