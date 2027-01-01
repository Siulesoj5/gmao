import { describe, expect, it } from 'vitest';
import { mover, type Pieza, piezasDeModelo, tramos } from '#lib/features/inicio/panel.ts';

const p = (bloque: Pieza['bloque'], tamano: Pieza['tamano']): Pieza => ({ bloque, tamano, fijo: false });

describe('el panel a medida', () => {
  it('una pieza entera va sola y las demás comparten dos columnas', () => {
    expect(
      tramos([p('cifras', 'entero'), p('por_hacer', 'ancho'), p('indicadores', 'estrecho'), p('preventivo', 'ancho')]),
    ).toEqual([
      { entero: 'cifras', anchas: [], estrechas: [] },
      { entero: null, anchas: ['por_hacer', 'preventivo'], estrechas: ['indicadores'] },
    ]);
    expect(tramos([p('costes', 'estrecho'), p('cifras', 'entero'), p('almacen', 'estrecho')])).toHaveLength(3);
  });
  it('un modelo ya hecho solo trae lo que esa persona puede ver', () => {
    const ve = (m: Parameters<typeof piezasDeModelo>[0], ...l: Pieza['bloque'][]) =>
      piezasDeModelo(m, l).map((x) => x.bloque);
    expect(ve('compras', 'costes', 'documentos', 'pedidos')).toEqual(['pedidos', 'costes', 'documentos']);
    expect(ve('calidad', 'por_hacer')).toEqual(['por_hacer']);
    expect(piezasDeModelo('almacen', ['almacen'])).toEqual([p('almacen', 'estrecho')]);
  });
  it('mueve una pieza sin salirse de la lista', () => {
    expect(mover(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(mover(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    expect(mover(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
  });
});
