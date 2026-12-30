import { expect, it } from 'vitest';
import { cambio, lejos, PUNTOS } from '#lib/features/autoevaluacion/vista.ts';

it('dice en palabras cuánto cambia', () => {
  expect(cambio(41.7, 40)).toBe('1,7 más que la anterior');
  expect(cambio(100, 130)).toBe('30 menos que la anterior');
  expect(cambio(50, 50)).toBe('igual que la anterior');
});
it('avisa cuando unos y otros están lejos', () => {
  expect(lejos([{ nota: 20 }, { nota: 50 }])).toBe(true);
  expect(lejos([{ nota: 30 }, { nota: 50 }])).toBe(false);
  expect(lejos([{ nota: 90 }])).toBe(false);
});
it('los puntos van de 5 en 5, de 0 a 100', () => {
  expect(PUNTOS.map((p) => p.valor).slice(0, 3)).toEqual([0, 5, 10]);
  expect(PUNTOS.at(-1)).toEqual({ valor: 100, texto: 'del todo' });
});
