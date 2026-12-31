import { describe, expect, it } from 'vitest';
import { sePuedeComprobar } from '../../../apps/server/src/features/ordenes/domain/respuesta.ts';

const o = (estado: string, fin: string | null = '2027-03-01 10:00:00', tipo = 'correctiva') => ({ tipo, estado, fin });

describe('cuándo se pregunta si funciona', () => {
  it('de una avería terminada, o cerrada hace 30 días como mucho', () => {
    expect(sePuedeComprobar(o('terminada'), '2027-06-01 10:00:00')).toBe(true);
    expect(sePuedeComprobar(o('cerrada'), '2027-03-31 10:00:00')).toBe(true);
    expect(sePuedeComprobar(o('cerrada'), '2027-03-31 10:00:01')).toBe(false);
  });
  it('no de lo que no está hecho ni de lo que no es una avería', () => {
    expect(sePuedeComprobar(o('en_curso', null), '2027-03-01 10:00:00')).toBe(false);
    expect(sePuedeComprobar(o('en_curso'), '2027-03-01 10:00:00')).toBe(false);
    expect(sePuedeComprobar(o('terminada', undefined, 'preventiva'), '2027-03-01 10:00:00')).toBe(false);
  });
});
