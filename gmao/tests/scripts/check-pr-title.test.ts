import { describe, expect, it } from 'vitest';
import { isConventional } from '../../scripts/check-pr-title.mjs';

describe('isConventional', () => {
  it.each([
    'feat: cierre de órdenes con la taxonomía',
    'fix(ordenes): no se duplica el historial',
    'refactor!: nueva API',
    'docs: guía',
  ])('acepta «%s»', (title) => expect(isConventional(title)).toBe(true));

  it.each([
    'Arreglo de las órdenes',
    'feat:sin espacio',
    'feature: tipo desconocido',
    'fix(Ordenes): ámbito en mayúsculas',
    '',
  ])('rechaza «%s»', (title) => expect(isConventional(title)).toBe(false));
});
