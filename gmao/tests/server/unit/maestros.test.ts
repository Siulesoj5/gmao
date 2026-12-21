import { describe, expect, it } from 'vitest';
import { normalizar, repetido } from '../../../apps/server/src/features/maestros/domain/normalizar.ts';
import { comprobarPadre, descendientes, rutas } from '../../../apps/server/src/features/ubicaciones/domain/arbol.ts';

describe('nombres de las tablas maestras', () => {
  it('se comparan sin tildes, mayúsculas, signos ni espacios de más', () => {
    expect(normalizar('  Nave  1 ')).toBe('nave 1');
    expect(normalizar('NAVE-1.')).toBe('nave 1');
    expect(normalizar('Almacén de Máquinas')).toBe('almacen de maquinas');
    expect(normalizar('Año')).toBe('ano');
  });

  it('encuentra el repetido', () => {
    const hay = [{ nombre: 'Nave 1' }, { nombre: 'Taller de soldadura' }];
    expect(repetido('nave  1', hay)).toEqual({ nombre: 'Nave 1' });
    expect(repetido('Taller de Soldadura.', hay)).toEqual({ nombre: 'Taller de soldadura' });
    expect(repetido('Nave 2', hay)).toBeUndefined();
  });
});

describe('árbol de ubicaciones', () => {
  const filas = [
    { id: 1, nombre: 'Nave 1', padre_id: null },
    { id: 2, nombre: 'Torneado', padre_id: 1 },
    { id: 3, nombre: 'Puesto 3', padre_id: 2 },
    { id: 4, nombre: 'Nave 2', padre_id: null },
  ];

  it('ruta completa de cada una', () => {
    const r = rutas(filas);
    expect(r.get(3)).toBe('Nave 1 › Torneado › Puesto 3');
    expect(r.get(4)).toBe('Nave 2');
  });

  it('lo que cuelga de cada una', () => {
    expect([...descendientes(filas, 1)].sort()).toEqual([1, 2, 3]);
    expect([...descendientes(filas, 4)]).toEqual([4]);
  });

  it('no se puede meter una ubicación dentro de sí misma ni de lo que cuelga de ella', () => {
    expect(() => comprobarPadre(filas, 1, 3)).toThrow('dentro de sí misma');
    expect(() => comprobarPadre(filas, 1, 1)).toThrow('dentro de sí misma');
    expect(() => comprobarPadre(filas, 1, 99)).toThrow('no existe');
    expect(() => comprobarPadre(filas, 3, 4)).not.toThrow();
    expect(() => comprobarPadre(filas, 0, null)).not.toThrow();
  });
});
