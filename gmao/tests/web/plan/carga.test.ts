import { expect, it } from 'vitest';
import { comoVa, nombrePeriodo } from '#lib/features/plan/carga.ts';

const p = (firme: number, capacidad: number) => ({
  ...{ desde: '2027-01-04', hasta: '2027-01-10', capacidad, firme, sin_persona: 0, previsto: 0, sin_estimar: 0 },
  trabajos: [],
});

it('dice si da tiempo, si se come el hueco de urgencias o si no da', () => {
  expect(comoVa(p(30, 40), 20)).toMatchObject({ texto: 'Quedan 10 h libres', tono: '' });
  // De 40 h, el 20 % son 8: pasar de 32 se come el hueco.
  expect(comoVa(p(33, 40), 20).tono).toBe('ambar');
  expect(comoVa(p(46, 40), 20)).toMatchObject({ texto: 'Sobran 6 h de trabajo', tono: 'rojo' });
  expect(comoVa(p(0, 0), 0).texto).toBe('Cerrado');
  expect(comoVa(p(2, 0), 0).tono).toBe('rojo');
});

it('nombra cada periodo', () => {
  expect(nombrePeriodo(p(0, 0), 'dia')).toBe('lun 4 ene');
  expect(nombrePeriodo(p(0, 0), 'semana')).toBe('4 ene – 10 ene');
  expect(nombrePeriodo(p(0, 0), 'mes')).toBe('ene 2027');
});
