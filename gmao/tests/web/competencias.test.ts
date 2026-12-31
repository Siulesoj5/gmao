import { describe, expect, it } from 'vitest';
import { aQuienLeFalta, celda, cobertura, type Todo } from '#lib/features/competencias/vista.ts';

const k = { id: 1, familia: '', nombre: 'Alinear', criterios: '', fuente: '', critica: true, activa: true };
const nivel = (usuario_id: number, n: number | null) => ({
  ...{ id: usuario_id, usuario_id, competencia_id: 1, nivel: n, fecha: '2027-01-01', revisar: null },
});
const pide = (id: number, perfil_id: number | null, n: number) => ({
  ...{ id, competencia_id: 1, nivel: n, obligatorio: true, perfil_id, clase_id: null, activo_id: perfil_id ? null : 7 },
  donde: '',
});
const datos: Todo = {
  ...{ competencias: [k], propias: [], ordenes: [], formaciones: [] },
  personas: [1, 2, 3].map((id) => ({ id, nombre: `P${id}` })),
  niveles: [nivel(1, 2), nivel(2, 1)],
  perfiles: [
    { id: 1, nombre: 'A', clasificacion: '', personas: [1, 2] },
    { id: 2, nombre: 'B', clasificacion: '', personas: [2, 3] },
  ],
  requisitos: [pide(1, 1, 1), pide(2, 2, 2), pide(3, null, 4)],
};

describe('quién sabe qué', () => {
  it('se pide lo más alto de sus perfiles, sin contar lo que piden las máquinas', () => {
    expect(celda(datos, 1, 1)).toMatchObject({ nivel: 2, pide: 1, falta: false });
    expect(celda(datos, 2, 1)).toMatchObject({ nivel: 1, pide: 2, falta: true });
    expect(celda(datos, 3, 1)).toMatchObject({ nivel: null, pide: 2, falta: true });
    expect(aQuienLeFalta(datos, 1)).toEqual([2, 3]);
    expect(aQuienLeFalta({ ...datos, perfiles: datos.perfiles.slice(0, 1) }, 1)).toEqual([]);
    expect(celda({ ...datos, perfiles: [] }, 3, 1)).toMatchObject({ nivel: null, pide: 0, falta: false });
  });
  it('lo crítico necesita dos personas que lo hagan solas', () => {
    expect(cobertura(datos, k)).toEqual({ solas: 1, pocas: true });
    expect(cobertura({ ...datos, niveles: [nivel(1, 2), nivel(2, 3)] }, k)).toEqual({ solas: 2, pocas: false });
    expect(cobertura(datos, { ...k, critica: false }).pocas).toBe(false);
  });
});
