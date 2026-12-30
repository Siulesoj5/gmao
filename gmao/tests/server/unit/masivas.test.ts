import { describe, expect, it } from 'vitest';
import { leerIds, resumir } from '../../../apps/server/src/features/masivas/domain/operaciones.ts';
import { ApiException } from '../../../apps/server/src/shared/errors.ts';

describe('operaciones en bloque', () => {
  it('los ids: enteros positivos, sin repetir, entre 1 y 200', () => {
    expect(leerIds([3, 1, 3, '2'])).toEqual([3, 1, 2]);
    for (const malo of [[], 'x', [0], [1.5], [-2], Array.from({ length: 201 }, (_, i) => i + 1)])
      expect(() => leerIds(malo)).toThrow(ApiException);
    expect(leerIds(Array.from({ length: 200 }, (_, i) => i + 1))).toHaveLength(200);
  });

  it('el resumen cuenta lo hecho como cambiado', () => {
    const f = (resultado: Parameters<typeof resumir>[0][number]['resultado']) => ({
      id: 1,
      nombre: null,
      resultado,
      antes: null,
      despues: null,
      mensaje: '',
    });
    expect(
      resumir([f('cambia'), f('hecho'), f('sin_cambio'), f('error'), f('fuera_de_ambito'), f('fuera_de_ambito')]),
    ).toEqual({
      total: 6,
      cambian: 2,
      sin_cambio: 1,
      errores: 1,
      fuera: 2,
    });
  });
});
