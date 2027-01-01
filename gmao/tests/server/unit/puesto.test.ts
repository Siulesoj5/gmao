import { describe, expect, it } from 'vitest';
import { horasDesde } from '../../../apps/server/src/features/posiciones/domain/puesto.ts';

describe('desde qué horas cuenta un plan al cambiar la máquina', () => {
  it('sigue: lo que llevaba la anterior cuenta en la nueva', () => {
    // Cada 500 h: la anterior se hizo a las 1000 y salió con 1300 (llevaba 300). La nueva tiene 40.
    // Cuenta desde 40 - 300 = -260, así que toca a las -260 + 500 = 240, es decir, 200 h después.
    const desde = horasDesde('sigue', { ultimas: 1000, horasAnterior: 1300, horasNueva: 40 });
    expect(desde).toBe(-260);
    expect(desde + 500 - 40).toBe(200);
  });
  it('un contador puesto a cero en la anterior no resta', () => {
    expect(horasDesde('sigue', { ultimas: 1000, horasAnterior: 5, horasNueva: 40 })).toBe(40);
  });
  it('empieza: desde las que tiene la nueva', () => {
    expect(horasDesde('empieza', { ultimas: 1000, horasAnterior: 1300, horasNueva: 40 })).toBe(40);
  });
});
