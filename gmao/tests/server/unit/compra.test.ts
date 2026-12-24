import { describe, expect, it } from 'vitest';
import { diasDeCobertura, redondearALote } from '../../../apps/server/src/features/almacen/domain/compra.ts';

describe('lista de compra en el servidor', () => {
  it('redondea hacia arriba al lote', () => {
    expect(redondearALote(13, 10)).toBe(20);
    expect(redondearALote(20, 10)).toBe(20);
    expect(redondearALote(10, 4)).toBe(12);
    expect(redondearALote(0.7, 0.25)).toBe(0.75);
    expect(redondearALote(7, 1)).toBe(7);
  });

  it('días que dura lo disponible', () => {
    // 3 disponibles a 1 cada 3 días (1/3 al día) → 9 días.
    expect(diasDeCobertura(3, 1 / 3)).toBe(9);
    // 10 a 0,4 al día → 25 días.
    expect(diasDeCobertura(10, 0.4)).toBe(25);
    expect(diasDeCobertura(0, 2)).toBe(0);
    expect(diasDeCobertura(5, 0)).toBeNull();
  });
});
