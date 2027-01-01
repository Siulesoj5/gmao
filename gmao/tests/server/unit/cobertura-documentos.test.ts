import { describe, expect, it } from 'vitest';
import { leerTramo } from '../../../apps/server/src/features/documentos/domain/aplica.ts';
import { type Alcance, cobertura } from '../../../apps/server/src/features/documentos/domain/cobertura.ts';

const maquinas = [
  { id: 1, clase_id: 10, criticidad: 'A', modelo_id: 5, numero_serie: 'A-10', con_plan: true },
  { id: 2, clase_id: 10, criticidad: 'B', modelo_id: 5, numero_serie: '', con_plan: false },
  { id: 3, clase_id: null, criticidad: 'A', modelo_id: null, numero_serie: '', con_plan: false },
];
const manual: Alcance = {
  ...{ id: 1, tipo: 'manual', general: false, activo_id: null, clase_id: null },
  ...{ modelos: [], excluidas: new Set<number>() },
};

describe('qué documentos faltan', () => {
  const faltan = (e: object, hay: Parameters<typeof cobertura>[2]) =>
    cobertura(
      { tipo: 'manual', clase_id: null, solo_criticas: false, solo_con_plan: false, ...e },
      maquinas,
      hay,
    ).faltan.map((m) => m.id);
  it('vale el de la máquina, el de su clase y el general, pero no el de otro tipo', () => {
    expect(faltan({}, [{ ...manual, activo_id: 1 }])).toEqual([2, 3]);
    expect(faltan({}, [{ ...manual, clase_id: 10 }])).toEqual([3]);
    expect(faltan({}, [{ ...manual, general: true }])).toEqual([]);
    expect(faltan({}, [{ ...manual, tipo: 'plano', general: true }])).toEqual([1, 2, 3]);
  });
  it('vale el de su modelo si se sabe la serie, y nunca para las que se han quitado', () => {
    const modelo = (desde: string) => ({ ...manual, modelos: [{ modelo_id: 5, ...leerTramo(desde, '') }] });
    expect(faltan({}, [modelo('')])).toEqual([3]);
    expect(faltan({}, [modelo('A-5')])).toEqual([2, 3]);
    expect(faltan({}, [{ ...manual, general: true, excluidas: new Set([2]) }])).toEqual([2]);
  });
  it('solo obliga a las de la clase y, si se pide, a las críticas', () => {
    expect(faltan({ clase_id: 10 }, [])).toEqual([1, 2]);
    expect(faltan({ solo_criticas: true }, [])).toEqual([1, 3]);
    expect(faltan({ solo_con_plan: true }, [])).toEqual([1]);
  });
});
