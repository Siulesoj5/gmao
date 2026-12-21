import { describe, expect, it } from 'vitest';
import { filasArbol, nombreNivel } from '#lib/features/maestros/indice.ts';

const u = (id: number, nombre: string, padre_id: number | null, activos = 0) => ({
  id,
  nombre,
  padre_id,
  activos,
  activo: 1,
});

describe('árbol de ubicaciones', () => {
  const lista = [
    u(3, 'Torneado', 1, 0),
    u(1, 'Nave 1', null, 1),
    u(4, 'Puesto T-1', 3, 2),
    u(5, 'Puesto T-2', 3, 2),
    u(2, 'Exterior', null, 3),
    u(6, 'Fresado', 1, 5),
  ];

  it('va en orden de lectura, por nombre, y suma las máquinas de dentro', () => {
    // Nave 1: 1 propia + Fresado 5 + Torneado (0 + 2 + 2) = 10.
    expect(filasArbol(lista).map((f) => [f.u.nombre, f.nivel, f.hijos, f.total])).toEqual([
      ['Exterior', 0, 0, 3],
      ['Nave 1', 0, 2, 10],
      ['Fresado', 1, 0, 5],
      ['Torneado', 1, 2, 4],
      ['Puesto T-1', 2, 0, 2],
      ['Puesto T-2', 2, 0, 2],
    ]);
  });

  it('no enseña lo que cuelga de una plegada, pero sigue sumándolo', () => {
    const f = filasArbol(lista, [3]);
    expect(f.map((x) => x.u.nombre)).toEqual(['Exterior', 'Nave 1', 'Fresado', 'Torneado']);
    expect(f[3]!.total).toBe(4);
  });

  it('una que cuelga de otra que no está sale arriba del todo', () => {
    expect(filasArbol([u(9, 'Suelta', 99)]).map((x) => x.nivel)).toEqual([0]);
  });

  it('los niveles se llaman nave, zona y puesto', () => {
    expect([0, 1, 2, 3].map(nombreNivel)).toEqual(['Nave', 'Zona', 'Puesto', 'Sitio']);
  });
});
