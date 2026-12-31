import { describe, expect, it } from 'vitest';
import { enPalabras, noLlega } from '../../../apps/server/src/features/competencias/domain/niveles.ts';

const pide = (competencia_id: number, nivel: number) => ({ competencia_id, nivel, nombre: `C${competencia_id}` });

describe('lo que se pide saber', () => {
  it('de una competencia pedida dos veces manda el nivel más alto', () => {
    expect(noLlega([pide(1, 1), pide(1, 3), pide(1, 2)], new Map([[1, 2]]))).toEqual([pide(1, 3)]);
    expect(noLlega([pide(1, 1), pide(1, 3)], new Map([[1, 3]]))).toEqual([]);
  });
  it('quien está sin evaluar no llega, tenga fila retirada o ninguna', () => {
    expect(noLlega([pide(1, 1), pide(2, 1)], new Map([[1, null]]))).toHaveLength(2);
    expect(noLlega([pide(1, 1)], new Map([[1, 0]]))).toHaveLength(1);
  });
  it('se dice con palabras', () => {
    expect(enPalabras(pide(1, 2))).toBe('C1 (sin ayuda)');
  });
});
