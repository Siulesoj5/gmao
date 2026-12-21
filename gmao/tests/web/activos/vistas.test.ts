import { describe, expect, it } from 'vitest';
import {
  averiasPorMes,
  enArbol,
  iconoClase,
  porUbicacion,
  porCodigo,
  ultimoNivel,
} from '#lib/features/activos/vistas.ts';

describe('vistas de máquinas', () => {
  it('dibujo según la clase', () => {
    expect(iconoClase('Torno')).toBe('torno');
    expect(iconoClase('Fresadora')).toBe('fresadora');
    expect(iconoClase('Instalación neumática')).toBe('neumatica');
    expect(iconoClase(null)).toBe('maquina');
  });

  it('valor de cada máquina por su código', () => {
    const m = porCodigo([
      { clave: 'TOR-04 · Torno paralelo', valor: 9.5 },
      { clave: 'FRE-01 · Fresadora universal', valor: 2 },
    ]);
    expect(m.get('TOR-04')).toBe(9.5);
    expect(m.get('FRE-01')).toBe(2);
  });

  it('último nivel de la taxonomía', () => {
    expect(ultimoNivel('Torno › Cabezal y husillo › Plato y garras')).toBe('Plato y garras');
    expect(ultimoNivel('Plato')).toBe('Plato');
  });

  it('averías por mes: 12 meses hasta el actual, solo correctivas no canceladas', () => {
    const ahora = new Date('2026-12-14T12:00:00Z');
    const meses = averiasPorMes(
      [
        { tipo: 'correctiva', estado: 'cerrada', creada: '2026-12-07 17:43:51' },
        { tipo: 'correctiva', estado: 'cerrada', creada: '2026-12-01 00:10:00' },
        { tipo: 'correctiva', estado: 'cancelada', creada: '2026-12-02 10:00:00' },
        { tipo: 'preventiva', estado: 'cerrada', creada: '2026-12-03 10:00:00' },
        { tipo: 'correctiva', estado: 'cerrada', creada: '2026-01-15 10:00:00' },
        // Fuera de la ventana: diciembre de 2025
        { tipo: 'correctiva', estado: 'cerrada', creada: '2025-12-31 23:00:00' },
      ],
      12,
      ahora,
    );
    expect(meses).toHaveLength(12);
    expect(meses[0]).toEqual({ clave: '2026-01', etiqueta: 'ene', n: 1 });
    expect(meses[11]).toEqual({ clave: '2026-12', etiqueta: 'dic', n: 2 });
    expect(meses.reduce((s, m) => s + m.n, 0)).toBe(3);
  });

  it('agrupa por ubicación, con las que no tienen al final y cada grupo por código', () => {
    const g = porUbicacion([
      { codigo: 'TOR-02', ubicacion: 'Nave 1 › Torneado' },
      { codigo: 'CT-01', ubicacion: '' },
      { codigo: 'TOR-01', ubicacion: 'Nave 1 › Torneado' },
      { codigo: 'FRE-01', ubicacion: 'Nave 1 › Fresado' },
    ]);
    expect(g.map((x) => [x.nombre, x.maquinas.map((m) => m.codigo)])).toEqual([
      ['Nave 1 › Fresado', ['FRE-01']],
      ['Nave 1 › Torneado', ['TOR-01', 'TOR-02']],
      ['Sin ubicación', ['CT-01']],
    ]);
  });
});

describe('árbol de activos', () => {
  it('pone cada máquina debajo de la suya, por código, y sube a raíz las que cuelgan de una que no está', () => {
    const lista = [
      { id: 3, padre_id: 1, codigo: 'TOR-1-CAB' },
      { id: 1, padre_id: null, codigo: 'LIN-1' },
      { id: 2, padre_id: 1, codigo: 'FRE-1' },
      { id: 4, padre_id: null, codigo: 'COMP' },
      { id: 5, padre_id: 99, codigo: 'SUELTA' },
    ];
    expect(enArbol(lista).map((a) => [a.codigo, a.nivel])).toEqual([
      ['COMP', 0],
      ['LIN-1', 0],
      ['FRE-1', 1],
      ['TOR-1-CAB', 1],
      ['SUELTA', 0],
    ]);
  });
  it('con un orden puesto, lo aplica entre las que cuelgan de la misma', () => {
    const lista = [
      { id: 1, padre_id: null, codigo: 'LIN-1', horas: 5 },
      { id: 2, padre_id: 1, codigo: 'FRE-1', horas: 10 },
      { id: 3, padre_id: 1, codigo: 'TOR-1', horas: 90 },
      { id: 4, padre_id: null, codigo: 'COMP', horas: 1 },
    ];
    expect(enArbol(lista, (a, b) => b.horas - a.horas).map((a) => a.codigo)).toEqual([
      'LIN-1',
      'TOR-1',
      'FRE-1',
      'COMP',
    ]);
  });
});
