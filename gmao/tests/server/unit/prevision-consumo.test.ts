import { describe, expect, it } from 'vitest';
import {
  errorDe,
  patronDe,
  prever,
  previsionDe,
  simular,
} from '../../../apps/server/src/features/almacen/domain/prevision.ts';

// Todos los valores están calculados a mano.
describe('previsión del consumo', () => {
  it('dice cómo se gasta con los cortes de 1,32 meses y 0,49 de variación', () => {
    expect(patronDe([0, 0, 0])).toBeNull();
    expect(patronDe([1, 1, 1, 1])).toBe('regular');
    expect(patronDe([0, 0, 2, 0, 0, 2])).toBe('intermitente');
    // Media 5,75 y varianza 67,69: CV² = 2,05.
    expect(patronDe([1, 1, 1, 20])).toBe('variable');
    // Media 10,5 y varianza 90,25: CV² = 0,82, y se gasta cada 3 meses.
    expect(patronDe([0, 0, 1, 0, 0, 20])).toBe('irregular');
  });

  it('calcula cada método', () => {
    expect(prever('media_3', [9, 1, 2, 3])).toBe(2);
    expect(prever('media_12', [99, ...Array<number>(12).fill(4)])).toBe(4);
    // 10 + 0,2 · (20 − 10)
    expect(prever('suavizado', [10, 20])).toBe(12);
    // z = 2 + 0,1 · (4 − 2) = 2,2 cada p = 2 meses; (1 − 0,05) · 2,2 / 2.
    expect(prever('croston', [0, 2, 0, 4])).toBeCloseTo(1.045, 10);
    expect(prever('croston', [0, 0])).toBe(0);
    expect(prever('media_3', [])).toBe(0);
  });

  it('mide el error solo con los meses de antes, y con pocos no lo dice', () => {
    expect(errorDe('media_12', [1, 1, 1, 1, 1])).toBeNull();
    // Se prueban los 3 últimos: falla 0, 0 y 3. Raíz de 9/3.
    expect(errorDe('media_12', [2, 2, 2, 2, 2, 5])).toBeCloseTo(Math.sqrt(3), 10);
  });

  it('usa el que menos se equivoca y, si empatan, el más sencillo', () => {
    expect(previsionDe([3, 3, 3, 3, 3, 3])).toMatchObject({ metodo: 'media_12', al_mes: 3, error: 0 });
    // Ha cambiado de golpe: la media corta se pone al día antes.
    expect(previsionDe([1, 1, 1, 1, 1, 1, 9, 9, 9, 9, 9, 9])).toMatchObject({ metodo: 'media_3', al_mes: 9 });
    expect(previsionDe([2, 4])).toMatchObject({ metodo: 'media_12', al_mes: 3, error: null });
  });
});

describe('probar otra forma de pedir', () => {
  const uno = [1, 1, 1, 1, 1, 1];
  it('con el punto de pedido que cubre la espera no falta nada', () => {
    // Quedan 3, 2, 1, 2, 1 y 2.
    expect(simular(uno, 2, { punto: 2, cantidad: 2 })).toEqual({
      ...{ punto: 2, cantidad: 2, media: 11 / 6, dias_sin: 0, falto: 0, pedidos: 3 },
    });
  });
  it('pidiendo al quedarse a cero falta mientras llega', () => {
    // Quedan 1, 0, −1, 0, −1 y 0.
    expect(simular(uno, 2, { punto: 0, cantidad: 2 })).toMatchObject({
      media: 1 / 6,
      dias_sin: 2,
      falto: 2,
      pedidos: 3,
    });
  });
  it('un gasto grande se pide de una vez, en varias tandas', () => {
    // De 3 se gastan 8: se deben 5 y hacen falta 3 tandas de 2 para pasar de 0.
    expect(simular([8, 0, 0], 1, { punto: 1, cantidad: 2 })).toMatchObject({ dias_sin: 1, falto: 5, pedidos: 1 });
  });
});
