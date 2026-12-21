import { describe, expect, it } from 'vitest';
import {
  grupoTrabajo,
  maquinasAtendidas,
  muchasIncidencias,
  tonoATiempo,
} from '#lib/features/proveedores/evaluacion.ts';

describe('evaluación de proveedores', () => {
  it('pinta las entregas a tiempo: menos del 80 % en rojo, hasta el 90 % en ámbar', () => {
    expect(tonoATiempo(78)).toBe('alerta');
    expect(tonoATiempo(80)).toBe('aviso');
    expect(tonoATiempo(89.9)).toBe('aviso');
    expect(tonoATiempo(92)).toBe('bien');
    expect(tonoATiempo(null)).toBe('');
  });

  it('marca más del 10 % de incidencias', () => {
    expect(muchasIncidencias(12)).toBe(true);
    expect(muchasIncidencias(10)).toBe(false);
    expect(muchasIncidencias(null)).toBe(false);
  });
});

describe('trabajos externos', () => {
  it('agrupa por el estado de la orden y solo deja los terminados este mes', () => {
    const mes = '2026-12-01';
    expect(grupoTrabajo({ estado: 'pendiente', fin: null }, mes)).toBe('pedido');
    expect(grupoTrabajo({ estado: 'asignada', fin: null }, mes)).toBe('pedido');
    expect(grupoTrabajo({ estado: 'en_espera', fin: null }, mes)).toBe('en_curso');
    expect(grupoTrabajo({ estado: 'cerrada', fin: '2026-12-03 10:00:00' }, mes)).toBe('terminado');
    expect(grupoTrabajo({ estado: 'cerrada', fin: '2026-11-28 10:00:00' }, mes)).toBeNull();
    expect(grupoTrabajo({ estado: 'cancelada', fin: null }, mes)).toBeNull();
  });

  it('cuenta los trabajos por máquina, de más a menos', () => {
    const m = maquinasAtendidas([
      { activo_id: 2, activo_codigo: 'TOR-02', activo_nombre: 'Torno 2' },
      { activo_id: 1, activo_codigo: 'TOR-01', activo_nombre: 'Torno 1' },
      { activo_id: 1, activo_codigo: 'TOR-01', activo_nombre: 'Torno 1' },
    ]);
    expect(m.map((x) => [x.codigo, x.trabajos])).toEqual([
      ['TOR-01', 2],
      ['TOR-02', 1],
    ]);
  });
});
