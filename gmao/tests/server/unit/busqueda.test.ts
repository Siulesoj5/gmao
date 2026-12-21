import { describe, expect, it } from 'vitest';
import {
  numeroPedido,
  palabras,
  plano,
  sePuedeBuscar,
} from '../../../apps/server/src/features/busqueda/domain/texto.ts';
import { ordenarGrupos } from '../../../apps/server/src/features/busqueda/domain/tipos.ts';

describe('texto de la búsqueda', () => {
  it('no distingue tildes, mayúsculas ni los signos de los códigos', () => {
    expect(plano('Avería de la TOR-04')).toBe('averia de la tor04');
    expect(plano('CIGÜEÑAL')).toBe('ciguenal');
    // La misma letra escrita en dos trozos (e + tilde), como la guardan algunos programas.
    expect(plano('ave\u0301ria')).toBe('averia');
  });

  it('separa las palabras, sin repetir y con un máximo de seis', () => {
    expect(palabras('  husillo   del torno husillo ')).toEqual(['husillo', 'del', 'torno']);
    expect(palabras('a b c d e f g h')).toHaveLength(6);
  });

  it('pide dos letras, pero una cifra basta', () => {
    expect(sePuedeBuscar('t')).toBe(false);
    expect(sePuedeBuscar(' - ')).toBe(false);
    expect(sePuedeBuscar('7')).toBe(true);
    expect(sePuedeBuscar('to')).toBe(true);
  });

  it('entiende el número de una orden escrito de varias formas', () => {
    const n = (q: string) => numeroPedido(q, ['orden', 'ot']);
    expect(['128', '#128', 'Orden 128', 'OT-128', 'n.º 128', 'orden n.º 128'].map(n)).toEqual(Array(6).fill(128));
    expect(['torno 128', '12a', 'orden', 'TOR-04'].map(n)).toEqual([null, null, null, null]);
  });
});

it('solo adelanta al grupo que tiene justo ese código', () => {
  const g = (tipo: string, mejor: number) => ({ tipo, mejor });
  expect(ordenarGrupos([g('orden', 4), g('repuesto', 2), g('proveedor', 0)]).map((x) => x.tipo)).toEqual([
    'proveedor',
    'orden',
    'repuesto',
  ]);
});
