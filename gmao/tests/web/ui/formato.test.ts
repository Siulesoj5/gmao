import { describe, expect, it } from 'vitest';
import { fecha, fechaHora, fechaLocal, numero, sinFormula, sumarDias } from '#lib/ui/formato.ts';

describe('formatos de pantalla', () => {
  it('fecha pasa AAAA-MM-DD (o un sello) a dd/mm/aaaa y deja un guion si no hay', () => {
    expect(fecha('2026-03-08')).toBe('08/03/2026');
    expect(fecha('2026-03-08 10:15:00')).toBe('08/03/2026');
    expect(fecha(null)).toBe('—');
  });

  it('numero usa la coma decimal y redondea a los decimales pedidos', () => {
    expect(numero(2.345, 1)).toBe('2,3');
    expect(numero(null)).toBe('—');
  });

  it('fechaHora devuelve el texto tal cual si no es un sello válido', () => {
    expect(fechaHora('no es fecha')).toBe('no es fecha');
    expect(fechaHora(null)).toBe('—');
  });

  it('un texto que una hoja de cálculo tomaría por fórmula se baja con un apóstrofo delante; un número, igual', () => {
    for (const t of ['=1+1', '@SUMA(A1)', '+CMD', '-2+3*cmd', '\t=1']) expect(sinFormula(t)).toBe(`'${t}`);
    for (const t of ['-12,5', '+34 600 000 000', '-1.250', 'Torno', '']) expect(sinFormula(t)).toBe(t);
  });
});

describe('fechas locales', () => {
  it('la fecha de hoy es la del reloj local, no la UTC', () => {
    // 1 de enero a las 00:30 en hora local: en UTC aún podría ser 31 de diciembre.
    expect(fechaLocal(new Date(2026, 0, 1, 0, 30))).toBe('2026-01-01');
    expect(fechaLocal(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
  });
  it('sumar días cruza meses, años y el 29 de febrero', () => {
    expect(sumarDias('2026-12-30', 3)).toBe('2027-01-02');
    expect(sumarDias('2024-02-28', 1)).toBe('2024-02-29');
    expect(sumarDias('2026-03-01', -1)).toBe('2026-02-28');
    // El cambio de hora de marzo no descoloca el día.
    expect(sumarDias('2026-03-28', 2)).toBe('2026-03-30');
  });
});
