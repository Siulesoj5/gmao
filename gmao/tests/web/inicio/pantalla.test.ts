import { expect, it } from 'vitest';
import { codigoDelEnlace, enlaceDe, haceCuanto } from '../../../apps/web/src/lib/features/inicio/pantalla.ts';

it('dice cuánto hace en corto', () => {
  const ahora = '2027-03-10 12:00:00';
  expect(haceCuanto('2027-03-10 11:15:00', ahora)).toBe('45 min');
  expect(haceCuanto('2027-03-09 10:00:00', ahora)).toBe('26 h');
  expect(haceCuanto('2027-03-07 11:00:00', ahora)).toBe('3 días');
  expect(haceCuanto('2027-03-10 12:05:00', ahora)).toBe('0 min');
  expect(haceCuanto(null, ahora)).toBe('');
});

it('saca del enlace el código, y nada que no lo sea', () => {
  const codigo = 'ab'.repeat(32);
  expect(codigoDelEnlace(new URL(enlaceDe('https://x.es', codigo)).hash)).toBe(codigo);
  expect(codigoDelEnlace('#corto')).toBe('');
});
