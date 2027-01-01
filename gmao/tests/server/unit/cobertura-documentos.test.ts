import { describe, expect, it } from 'vitest';
import { cobertura } from '../../../apps/server/src/features/documentos/domain/cobertura.ts';

const maquinas = [
  { id: 1, clase_id: 10, criticidad: 'A' },
  { id: 2, clase_id: 10, criticidad: 'B' },
  { id: 3, clase_id: null, criticidad: 'A' },
];
const manual = { tipo: 'manual', general: false, activo_id: null, clase_id: null } as const;

describe('qué documentos faltan', () => {
  const faltan = (e: object, hay: Parameters<typeof cobertura>[2]) =>
    cobertura({ tipo: 'manual', clase_id: null, solo_criticas: false, ...e }, maquinas, hay).faltan.map((m) => m.id);
  it('vale el de la máquina, el de su clase y el general, pero no el de otro tipo', () => {
    expect(faltan({}, [{ ...manual, activo_id: 1 }])).toEqual([2, 3]);
    expect(faltan({}, [{ ...manual, clase_id: 10 }])).toEqual([3]);
    expect(faltan({}, [{ ...manual, general: true }])).toEqual([]);
    expect(faltan({}, [{ ...manual, tipo: 'plano', general: true }])).toEqual([1, 2, 3]);
  });
  it('solo obliga a las de la clase y, si se pide, a las críticas', () => {
    expect(faltan({ clase_id: 10 }, [])).toEqual([1, 2]);
    expect(faltan({ solo_criticas: true }, [])).toEqual([1, 3]);
  });
});
