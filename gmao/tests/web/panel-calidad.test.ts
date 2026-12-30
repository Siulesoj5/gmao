import { expect, it } from 'vitest';
import { conNombre, filtrar, type Pendiente } from '#lib/features/calidad/panel.ts';

it('pone nombre a las barras, también a lo que no lo dice', () => {
  const b = (clave: string) => [{ clave }];
  expect(conNombre(b('recepcion'), 'origen')[0]!.clave).not.toBe('recepcion');
  expect(conNombre(b(''), 'gravedad')[0]!.clave).toBe('Sin valorar');
  expect(conNombre(b('TOR-01 · Torno'), 'maquina')[0]!.clave).toBe('TOR-01 · Torno');
  expect(conNombre(b(''), 'proveedor')[0]!.clave).toBe('Sin proveedor');
});
it('filtra por tipo, por quién y por prisa', () => {
  const p = (tipo: Pendiente['tipo'], responsable_id: number | null, prisa: boolean): Pendiente => ({
    ...{ tipo, id: 1, titulo: 'x', que: 'y', fecha: null, responsable: null, grave: false, de: null },
    ...{ responsable_id, prisa },
  });
  const l = [p('accion', 1, true), p('accion', 2, false), p('control', null, true)];
  const con = (f: object) => filtrar(l, { tipo: '', mio: false, prisa: false, ...f }, 1).length;
  expect([con({}), con({ tipo: 'accion' }), con({ mio: true }), con({ prisa: true })]).toEqual([3, 2, 1, 2]);
});
