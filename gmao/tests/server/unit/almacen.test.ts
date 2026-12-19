import { describe, expect, it } from 'vitest';
import {
  cantidadAPedir,
  consumoDiario,
  hayQuePedir,
  precioMedio,
  puntoDePedido,
  puntoEfectivo,
} from '../../../apps/server/src/features/almacen/domain/valoracion.ts';

describe('precio medio ponderado (PGC, NRV 10.ª)', () => {
  it('10 ud a 5 € y entran 5 ud a 8 €: (10·5 + 5·8) / 15 = 90 / 15 = 6 €', () => {
    expect(precioMedio(10, 5, 5, 8)).toBe(6);
  });

  it('3 ud a 12,50 € y entran 2 ud a 10 €: (37,5 + 20) / 5 = 11,50 €', () => {
    expect(precioMedio(3, 12.5, 2, 10)).toBe(11.5);
  });

  it('sin existencias (o en negativo), el precio es el de la entrada', () => {
    expect(precioMedio(0, 99, 4, 7.25)).toBe(7.25);
    expect(precioMedio(-2, 99, 4, 7.25)).toBe(7.25);
  });

  it('una entrada de cero o negativa no vale', () => {
    expect(() => precioMedio(1, 1, 0, 1)).toThrow();
  });
});

describe('punto de pedido s = d·L + SS', () => {
  it('0,5 ud/día con 20 días de plazo y 3 de seguridad: 0,5·20 + 3 = 13', () => {
    expect(puntoDePedido(0.5, 20, 3)).toBe(13);
  });

  it('consumo diario: 73 ud en 365 días = 0,2 ud/día; 0,2·15 + 2 = 5', () => {
    expect(consumoDiario(73)).toBeCloseTo(0.2, 10);
    expect(puntoDePedido(consumoDiario(73), 15, 2)).toBe(5);
  });
});

describe('cuándo y cuánto pedir (mínimo y máximo)', () => {
  const r = (existencias: number, extra: Partial<Parameters<typeof cantidadAPedir>[0]> = {}) => ({
    existencias,
    stock_minimo: 2,
    stock_maximo: 10,
    punto_pedido: 4,
    ...extra,
  });

  it('se pide al llegar al punto de pedido, hasta el máximo', () => {
    expect(hayQuePedir(r(5))).toBe(false);
    expect(cantidadAPedir(r(5))).toBe(0);
    expect(hayQuePedir(r(4))).toBe(true);
    expect(cantidadAPedir(r(4))).toBe(6);
    expect(cantidadAPedir(r(0))).toBe(10);
  });

  it('sin punto de pedido vale el stock mínimo; sin máximo se pide hasta el punto más una unidad', () => {
    const sinPunto = r(2, { punto_pedido: null, stock_maximo: null });
    expect(puntoEfectivo(sinPunto)).toBe(2);
    expect(cantidadAPedir(sinPunto)).toBe(1);
    expect(cantidadAPedir(r(0.5, { punto_pedido: null, stock_maximo: null }))).toBe(3);
  });

  it('un repuesto sin mínimo ni punto de pedido no se pide nunca', () => {
    expect(hayQuePedir({ existencias: 0, stock_minimo: 0, stock_maximo: null, punto_pedido: null })).toBe(false);
  });
});
