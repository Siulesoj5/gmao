import { describe, expect, it } from 'vitest';
import { comparar, costeAnual, type Supuestos } from '../../../apps/server/src/features/costes/domain/renovar.ts';

// Factores de las tablas de interés al 5 % (Blank y Tarquin): (A/P, 10) = 0,12950; (A/F, 10) = 0,07950; (A/P, 4) = 0,28201.
const base: Supuestos = {
  ...{ interes: 5, seguir_arreglo: 3000, seguir_venta: 1000, seguir_anual: 1200, seguir_sube: 0, seguir_anios: 4 },
  ...{ cambiar_precio: 12_000, cambiar_anual: 500, cambiar_anios: 10, cambiar_final: 2000 },
};

describe('coste anual equivalente', () => {
  it('coincide con los factores de las tablas', () => {
    expect(costeAnual({ hoy: 12_000, anual: 500, final: 2000, anios: 10, interes: 5 })).toBeCloseTo(
      // 12000 · 0,129505 + 500 − 2000 · 0,079505
      1895.05,
      1,
    );
    // 4000 · 0,282012 + 1200
    expect(costeAnual({ hoy: 4000, anual: 1200, anios: 4, interes: 5 })).toBeCloseTo(2328.05, 1);
  });

  it('sin interés es la suma entre los años, y cuenta lo que sube el mantenimiento', () => {
    expect(costeAnual({ hoy: 1000, anual: 100, anios: 5, interes: 0 })).toBe(300);
    // (100 + 110) / 2
    expect(costeAnual({ hoy: 0, anual: 100, sube: 10, anios: 2, interes: 0 })).toBeCloseTo(105, 9);
    // Al 10 %, 100 y 110 valen hoy 90,909 + 90,909 = 181,818; por (A/P, 10 %, 2) = 0,576190 son 104,76.
    expect(costeAnual({ hoy: 0, anual: 100, sube: 10, anios: 2, interes: 10 })).toBeCloseTo(104.76, 2);
  });
});

describe('seguir o cambiar', () => {
  it('dice cuál sale mejor y con cuánto mantenimiento daría igual', () => {
    const r = comparar(base);
    expect([r.seguir, r.cambiar, r.sale]).toEqual([2328.05, 1895.05, 'cambiar']);
    // 1200 − (2328,05 − 1895,05)
    expect(r.empate).toBeCloseTo(767, 1);
    expect(comparar({ ...base, seguir_anual: r.empate! }).sale).toBe('parecido');
  });

  it('con menos de un 5 % de diferencia sale parecido', () => {
    expect(comparar({ ...base, seguir_anual: 767 + 90 }).sale).toBe('parecido');
    expect(comparar({ ...base, seguir_anual: 767 + 100 }).sale).toBe('cambiar');
    expect(comparar({ ...base, seguir_anual: 767 - 100 }).sale).toBe('seguir');
  });

  it('si aunque no costara nada mantenerla saldría mejor cambiarla, no hay empate', () => {
    expect(comparar({ ...base, seguir_arreglo: 20_000 }).empate).toBeNull();
  });

  it('dice qué números cambiarían el resultado', () => {
    const de = Object.fromEntries(comparar(base).dudas.map((d) => [d.clave, [d.menos, d.mas]]));
    // Con la nueva un 20 % más cara: 14400 · 0,129505 + 500 − 159,01 = 2205,86; la diferencia es del 5,5 %.
    expect(de['cambiar_precio']).toEqual(['cambiar', 'cambiar']);
    // Con 960 al año, 2088,05: un 10 % más.
    expect(de['seguir_anual']).toEqual(['cambiar', 'cambiar']);
    expect(comparar({ ...base, seguir_anual: 950 }).dudas.find((d) => d.clave === 'seguir_anual')).toMatchObject({
      ...{ menos: 'parecido', mas: 'cambiar' },
    });
    expect(comparar({ ...base, interes: 0 }).dudas.map((d) => d.clave)).not.toContain('interes');
  });
});
