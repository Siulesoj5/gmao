import { describe, expect, it } from 'vitest';
import { direccionPropia, repetir, unico } from '../../../apps/web/src/lib/features/almacen/codigos.ts';

describe('leer códigos', () => {
  it('solo abre direcciones de esta misma web y de lo que lleva etiqueta', () => {
    const o = 'https://taller.example';
    expect(direccionPropia(`${o}/almacen/hueco?almacen=1&hueco=A-1`, o)).toBe('/almacen/hueco?almacen=1&hueco=A-1');
    expect(direccionPropia(`${o}/m/TOR-1 `, o)).toBe('/m/TOR-1');
    expect(direccionPropia(`${o}/administracion`, o)).toBeNull();
    expect(direccionPropia('https://otra.example/almacen/1', o)).toBeNull();
    expect(direccionPropia('ROD-1', o)).toBeNull();
  });
  it('con una sola cosa se abre sin preguntar', () => {
    const m = { id: 1, codigo: 'A', nombre: '' };
    expect(unico({ repuestos: [], huecos: [], maquinas: [m] })).toBe(true);
    expect(unico({ repuestos: [], huecos: [], maquinas: [m, m] })).toBe(false);
    expect(unico({ repuestos: [], huecos: [], maquinas: [] })).toBe(false);
  });
  it('repite cada etiqueta las veces que se pide', () => {
    const e = (clave: string) => ({ clave, codigo: clave, nombre: '', ruta: '/' });
    expect(repetir([e('a'), e('b'), e('c')], { a: 2, c: 1 }).map((x) => x.clave)).toEqual(['a-0', 'a-1', 'c-0']);
    expect(repetir([e('a')], { a: 999 })).toHaveLength(50);
  });
});
