import { describe, expect, it } from 'vitest';
import { DE_ENTRADA, sugerida, valorar } from '../../../apps/server/src/features/proveedores/domain/valoracion.ts';

const m = DE_ENTRADA.material;
describe('valoración de un proveedor', () => {
  it('media con los pesos', () => {
    // 90·0,4 + 100·0,3 + 80·0,1 + 95·0,2 = 36 + 30 + 8 + 19 = 93.
    const r = valorar(m, {
      ...{ entregas: { casos: 10, bien: 9 }, material: { casos: 4, bien: 4 } },
      ...{ incidencias: { casos: 10, bien: 8 }, no_conformidades: { casos: 20, bien: 19 } },
    });
    expect(r).toMatchObject({ nota: 93, cobertura: 100 });
  });
  it('lo que no tiene casos no cuenta, y su peso se reparte', () => {
    // Quedan 40 y 20: (50·40 + 80·20)/60 = 60.
    const r = valorar(m, { entregas: { casos: 4, bien: 2 }, no_conformidades: { casos: 5, bien: 4 } });
    expect(r).toMatchObject({ nota: 60, cobertura: 60 });
    expect(r.criterios[1]).toMatchObject({ criterio: 'material', casos: 0, valor: null });
  });
  it('con menos casos del mínimo, o menos de la mitad del peso, no hay nota', () => {
    expect(valorar(m, { entregas: { casos: 2, bien: 2 } })).toMatchObject({ nota: null, cobertura: 0 });
    expect(valorar(m, { entregas: { casos: 9, bien: 9 } })).toMatchObject({ nota: null, cobertura: 40 });
  });
  it('sugiere según la nota', () => {
    expect([80, 79.9, 60, 59.9, null].map((n) => sugerida(n, m))).toEqual([
      ...['mantener', 'condicionar', 'condicionar', 'suspender', 'revisar'],
    ]);
  });
  it('los de entrada suman 100', () => {
    for (const x of Object.values(DE_ENTRADA)) expect(x.criterios.reduce((s, c) => s + c.peso, 0)).toBe(100);
  });
});
