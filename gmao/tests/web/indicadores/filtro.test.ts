import { describe, expect, it } from 'vitest';
import { filtrar, grupos, VACIO } from '../../../apps/web/src/lib/features/indicadores/filtro.ts';

const x = (nombre: string, familia: string, mas: object = {}) => ({
  ...{ nombre, familia, formula: 'Horas ÷ averías', nivel: 'tactico' as const, responsable: null },
  ...{ cumple: null, objetivo: null, estado: 'valido' as const, ...mas },
});
const objetivo = { meta: 1 } as never;
const LISTA = [
  x('Reparación', 'Fiabilidad', { cumple: 'mal', objetivo }),
  x('Coste', 'Costes', { estado: 'parcial' }),
  x('Mío', 'Propios', { responsable: 'Ana', cumple: 'bien', objetivo }),
];
const salen = (f: object) => filtrar(LISTA, { ...VACIO, ...f }).map((y) => y.nombre);

describe('buscar en el catálogo de indicadores', () => {
  it('por lo que se escribe, el tema, cómo está y quién lo lleva', () => {
    expect(salen({})).toHaveLength(3);
    expect(salen({ busca: ' reparacion' })).toEqual(['Reparación']);
    expect(salen({ busca: 'ana' })).toEqual(['Mío']);
    expect(salen({ familia: 'Costes' })).toEqual(['Coste']);
    expect(salen({ situacion: 'mal' })).toEqual(['Reparación']);
    expect(salen({ situacion: 'sin_objetivo' })).toEqual(['Coste']);
    expect(salen({ situacion: 'sin_datos' })).toEqual(['Coste']);
    expect(salen({ responsable: 'Ana', familia: 'Costes' })).toEqual([]);
  });
  it('los favoritos van primero y no se repiten', () => {
    const g = grupos(LISTA, (y) => y.nombre === 'Coste').map((y) => [y.nombre, y.lista.map((z) => z.nombre)]);
    expect(g).toEqual([
      ['Tus favoritos', ['Coste']],
      ['Fiabilidad', ['Reparación']],
      ['Propios', ['Mío']],
    ]);
  });
});
