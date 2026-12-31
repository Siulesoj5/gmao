import { describe, expect, it } from 'vitest';
import { avisoQueToca, puedePasar } from '../../../apps/server/src/features/habilitaciones/domain/papeles.ts';

describe('títulos, carnés y autorizaciones', () => {
  it('avisa a 90, 60, 30 y 7 días y al caducar', () => {
    const hoy = '2027-01-01';
    // Enero tiene 31 días y febrero 28: del 1 de enero al 1 de abril van 90.
    expect(avisoQueToca('2027-04-02', hoy)).toBeNull();
    expect(avisoQueToca('2027-04-01', hoy)).toBe(90);
    expect(avisoQueToca('2027-03-02', hoy)).toBe(60);
    expect(avisoQueToca('2027-01-31', hoy)).toBe(30);
    expect(avisoQueToca('2027-01-09', hoy)).toBe(30);
    expect(avisoQueToca('2027-01-08', hoy)).toBe(7);
    expect(avisoQueToca('2027-01-01', hoy)).toBe(7);
    expect(avisoQueToca('2026-12-31', hoy)).toBe(0);
  });

  it('lo suspendido puede volver a valer; lo retirado no', () => {
    expect(puedePasar('pendiente', 'valida')).toBe(true);
    expect(puedePasar('pendiente', 'suspendida')).toBe(false);
    expect(puedePasar('suspendida', 'valida')).toBe(true);
    expect(puedePasar('valida', 'pendiente')).toBe(false);
    expect(puedePasar('retirada', 'valida')).toBe(false);
  });
});
