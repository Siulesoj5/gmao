import { describe, expect, it } from 'vitest';
import type { Lista } from '../../../apps/server/src/features/maestros/domain/listas.ts';
import { juntarPegas, type Repasable, repasarLista } from '../../../apps/server/src/features/maestros/domain/repaso.ts';

const lista: Lista = {
  ...{ tabla: 'x', nombre: 'X', detalle: { columna: 'norma', nombre: 'Norma' }, usos: [], fijos: ['FIJO'] },
  numero: { columna: 'meses', nombre: 'Meses', min: 1, max: 9 },
};
const fila = (codigo: string, b: Partial<Repasable> = {}): Repasable => ({
  ...{ codigo, nombre: `Nombre ${codigo.repeat(4)}`, detalle: 'UNE', numero: 3, usos: 1, estado: 'activo' },
  ...{ sustituido_por: null, conversion: null, ...b },
});
const de = (filas: Repasable[], l = lista) =>
  Object.fromEntries(
    repasarLista(l, filas).pegas.map((p) => [p.clase, p.ejemplos.map((e) => `${e.codigo} ${e.nota}`.trim())]),
  );

describe('qué hay que repasar en una tabla maestra', () => {
  it('lo que está bien no sale', () => {
    expect(repasarLista(lista, [fila('A'), fila('B')])).toEqual({ cuantos: 2, pegas: [] });
  });

  it('dice lo que falta, lo retirado que sigue puesto y lo que nadie usa', () => {
    expect(
      de([
        fila('A', { detalle: '', numero: null }),
        fila('B', { estado: 'obsoleto', usos: 2, sustituido_por: 'A' }),
        fila('C', { estado: 'suspendido', usos: 0 }),
        fila('D', { usos: 0 }),
        fila('FIJO', { usos: 0 }),
        fila('E', { estado: 'pendiente', usos: 0 }),
        fila('F', { estado: 'archivado', usos: 5 }),
        fila('G', { conversion: { dimension: 'longitud', factor: null } }),
        fila('H', { conversion: { dimension: 'cantidad', factor: null } }),
      ]),
    ).toEqual({
      por_validar: ['E'],
      incompleto: ['A falta norma, meses', 'G falta cómo se convierte'],
      retirado: ['B 2 veces; ahora es A'],
      sin_usar: ['D'],
    });
  });

  it('si el dato es opcional no falta, y los repetidos salen una vez por pareja', () => {
    const l: Lista = { ...lista, detalle: { columna: 'norma', nombre: 'Norma', opcional: true } };
    expect(de([fila('A', { detalle: '', nombre: 'Rodamiento' }), fila('B', { nombre: 'Rodamientos' })], l)).toEqual({
      repetido: ['A se parece a «Rodamientos», B'],
    });
  });

  it('cuenta todos, pero solo enseña los veinte primeros', () => {
    const [p] = juntarPegas({
      sin_usar: Array.from({ length: 25 }, (_, i) => ({ id: i, codigo: String(i), nombre: '', nota: '' })),
    });
    expect([p!.total, p!.ejemplos.length]).toEqual([25, 20]);
  });
});
