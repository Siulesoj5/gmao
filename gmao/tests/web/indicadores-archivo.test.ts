import { describe, expect, it } from 'vitest';
import { aArchivo, deArchivo, type Receta } from '../../apps/web/src/lib/features/indicadores/propios.ts';

describe('llevar indicadores de un sitio a otro', () => {
  const receta: Receta = {
    ...{ nombre: 'Trabajo por avería', para_que: '', sentido: 'baja', decimales: 1, nivel: 'operativo' },
    ...{ formula: 'horas_trabajo / averias', porcentaje: false },
  };
  it('lo que se descarga se vuelve a leer igual, sin personas', () => {
    const a = aArchivo([
      {
        ...{ ...receta, id: 1, codigo: 'propio1', responsable_id: 7, responsable: 'Ana', revisor_id: null },
        ...{ revisor: null, retirado: null, retirado_motivo: '' },
        versiones: [
          {
            ...{ version: 1, formula: receta.formula, porcentaje: false, legible: '', unidad: 'h', motivo: '' },
            ...{ estado: 'publicada', usuario: 'Ana', creado: '', publicada: '', publicada_por: null },
          },
        ],
      },
    ]);
    expect(deArchivo(JSON.stringify(a))).toEqual([receta]);
    expect(JSON.stringify(a)).not.toContain('Ana');
  });
  it('no lee otros archivos ni otros esquemas, y arregla lo que no conoce', () => {
    expect(() => deArchivo('hola')).toThrow('No es un archivo');
    expect(() => deArchivo('{"indicadores":[]}')).toThrow('No es un archivo');
    expect(() => deArchivo('{"tipo":"gmao-indicadores","esquema":2,"indicadores":[]}')).toThrow('otra versión');
    const raro = {
      tipo: 'gmao-indicadores',
      esquema: 1,
      indicadores: [{ sentido: 'x', decimales: 99, permiso: 'todo' }],
    };
    expect(deArchivo(JSON.stringify(raro))).toEqual([
      { nombre: '', para_que: '', formula: '', sentido: 'sin', nivel: 'tactico', decimales: 1, porcentaje: false },
    ]);
  });
});
