import { expect, it } from 'vitest';
import { entradaCrear, filtrar } from '../../../apps/web/src/lib/ui/menu.svelte.ts';

const opciones = [{ texto: 'Rodamientos', otros: 'Cojinete\nBolillero' }, { texto: 'Filtros' }];

it('una opción se encuentra por cualquiera de sus nombres, y no se ofrece añadir lo que ya está', () => {
  expect(filtrar(opciones, 'boli')).toEqual([opciones[0]]);
  expect(entradaCrear({ que: 'una familia', hacer: () => 0 }, opciones, 'cojinete')).toEqual([]);
  expect(entradaCrear({ que: 'una familia', hacer: () => 0 }, opciones, 'cojin')).toHaveLength(1);
});
