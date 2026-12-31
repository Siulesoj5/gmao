import { describe, expect, it } from 'vitest';
import { alternar, porParecido, tituloDe } from '#lib/features/ordenes/sintomas.ts';

describe('lo que se nota', () => {
  it('pone y quita, y escribe el título', () => {
    expect(alternar(['a'], 'b')).toEqual(['a', 'b']);
    expect(alternar(['a', 'b'], 'a')).toEqual(['b']);
    expect(tituloDe(['Ruido raro', 'Vibra mucho'])).toBe('Ruido raro, vibra mucho');
    expect(tituloDe([])).toBe('');
    expect(tituloDe(['x'.repeat(200)])).toHaveLength(160);
  });
  it('los avisos más parecidos salen primero', () => {
    const abiertas = [
      { id: 1, sintomas: [] },
      { id: 2, sintomas: ['RUI', 'VIB'] },
      { id: 3, sintomas: ['RUI'] },
    ];
    expect(porParecido(abiertas, ['RUI', 'VIB']).map((o) => [o.id, o.iguales])).toEqual([
      [2, 2],
      [3, 1],
      [1, 0],
    ]);
  });
});
