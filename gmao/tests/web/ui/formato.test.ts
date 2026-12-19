import { describe, expect, it } from 'vitest';
import { fecha, fechaHora, numero } from '#lib/ui/formato.ts';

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
});
