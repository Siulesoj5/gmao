import { expect, it } from 'vitest';
import { comoSeVende, enEnvases } from '../../../apps/web/src/lib/features/almacen/compra.ts';

it('cuenta una cantidad en cajas', () => {
  expect(enEnvases(30, 'caja', 10)).toBe('3 cajas de 10');
  expect(enEnvases(10, 'caja', 10)).toBe('1 caja de 10');
  expect(enEnvases(13, 'caja', 10)).toBe('1 caja de 10 y 3 sueltos');
  expect(enEnvases(4, 'caja', 10)).toBe('4 sueltos, menos de lo que trae cada caja (10)');
  expect(enEnvases(40, 'bidón', 20)).toBe('2 bidones de 20');
  expect(enEnvases(0.3, 'bolsa', 0.1)).toBe('3 bolsas de 0,1');
});

it('lo suelto no se cuenta en cajas', () => {
  expect(enEnvases(30, '', null)).toBeNull();
  expect(comoSeVende('', 10)).toBeNull();
  expect(comoSeVende('rollo', 25)).toBe('rollo de 25');
});
