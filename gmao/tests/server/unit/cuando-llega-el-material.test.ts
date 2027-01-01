import { expect, it } from 'vitest';
import { cuandoLlega } from '../../../apps/server/src/features/plan/domain/material.ts';

const hueco = (orden_id: number, repuesto_id: number, falta: number) => ({ orden_id, repuesto_id, falta });
const pedido = (repuesto_id: number, dia: string | null, cantidad: number) => ({ repuesto_id, dia, cantidad });

it('cuenta los pedidos por orden de llegada, hasta que hay bastante', () => {
  const pedidos = [pedido(1, '2027-02-10', 2), pedido(1, '2027-02-01', 1)];
  expect(cuandoLlega([hueco(7, 1, 1)], pedidos).get(7)).toBe('2027-02-01');
  expect(cuandoLlega([hueco(7, 1, 3)], pedidos).get(7)).toBe('2027-02-10');
  expect(cuandoLlega([hueco(7, 1, 4)], pedidos).get(7)).toBeNull();
});

it('una orden espera al que más tarda, y sin fecha de uno no se dice ninguna', () => {
  const pedidos = [pedido(1, '2027-02-10', 5), pedido(2, '2027-02-03', 5), pedido(3, null, 5)];
  expect(cuandoLlega([hueco(7, 1, 1), hueco(7, 2, 1)], pedidos).get(7)).toBe('2027-02-10');
  expect(cuandoLlega([hueco(7, 3, 1), hueco(7, 1, 1)], pedidos).get(7)).toBeNull();
  expect(cuandoLlega([hueco(7, 1, 1), hueco(7, 3, 1)], pedidos).get(7)).toBeNull();
});
