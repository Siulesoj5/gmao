import { expect, it } from 'vitest';
import { type Escala, pasa, significa } from '#lib/features/amfe/vista.ts';

const n = [
  { valor: 1, texto: 'Poco' },
  { valor: 9, texto: 'Mucho' },
];
const e: Escala = { gravedad: n, frecuencia: n, deteccion: n, limite_npr: 81, limite_gravedad: 10 };
it('lee la escala con la que se hizo', () => {
  expect(significa(e, 'gravedad', 9)).toBe('Mucho');
  expect(significa(e, 'gravedad', 5)).toBe('5');
  expect(pasa({ gravedad: 9, frecuencia: 9, deteccion: 1 }, e)).toBe(true);
  expect(pasa({ gravedad: 9, frecuencia: 1, deteccion: 1 }, e)).toBe(false);
  expect(pasa({ gravedad: 9, frecuencia: 1, deteccion: 1 }, { ...e, limite_gravedad: 9 })).toBe(true);
});
