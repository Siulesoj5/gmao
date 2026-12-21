import { describe, expect, it } from 'vitest';
import { conexionCorta, estadoHabilitacion } from '#lib/features/usuarios/personas.ts';

describe('estado de una habilitación', () => {
  const hoy = '2026-12-21';
  it('sin caducidad siempre vale', () => expect(estadoHabilitacion(null, hoy)).toBe('vigente'));
  it('el día que caduca todavía vale; el siguiente, no', () => {
    expect(estadoHabilitacion('2026-12-21', hoy)).toBe('pronto');
    expect(estadoHabilitacion('2026-12-20', hoy)).toBe('caducada');
  });
  it('avisa 30 días antes', () => {
    // Del 21 de diciembre al 20 de enero van 10 + 20 = 30 días; al 21 de enero, 31.
    expect(estadoHabilitacion('2027-01-20', hoy)).toBe('pronto');
    expect(estadoHabilitacion('2027-01-21', hoy)).toBe('vigente');
  });
});

describe('última conexión en corto', () => {
  const ahora = new Date(2026, 11, 21, 12, 0);
  it('hoy, ayer o el día', () => {
    expect(conexionCorta(new Date(2026, 11, 21, 9, 5).toISOString(), ahora)).toBe('hoy 9:05');
    expect(conexionCorta(new Date(2026, 11, 20, 20, 30).toISOString(), ahora)).toBe('ayer 20:30');
    expect(conexionCorta(new Date(2026, 11, 3, 8, 0).toISOString(), ahora)).toBe('3 dic');
    expect(conexionCorta(new Date(2025, 4, 2, 8, 0).toISOString(), ahora)).toBe('2 may 2025');
    expect(conexionCorta(null, ahora)).toBe('nunca');
  });
});
