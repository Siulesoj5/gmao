import { describe, expect, it } from 'vitest';
import {
  type Comparable,
  mensajeParecido,
  Parecidos,
} from '../../../apps/server/src/features/almacen/domain/parecidos.ts';

const pieza = (x: Partial<Comparable>): Comparable => ({
  ...{ codigo: '', descripcion: '', fabricante: '', referencia_fabricante: '', talla: '' },
  ...x,
});
const porque = (a: Partial<Comparable>, b: Partial<Comparable>) =>
  new Parecidos([pieza(a)]).buscar(pieza(b))[0]?.porque ?? null;

describe('repuestos parecidos', () => {
  it('por el código o la referencia, sin contar guiones, espacios ni mayúsculas', () => {
    expect(porque({ codigo: 'ROD-6205-2RS' }, { codigo: 'rod 6205 2rs' })).toBe('codigo');
    expect(porque({ referencia_fabricante: '6205-2RS' }, { referencia_fabricante: '6205 2RS' })).toBe('referencia');
    expect(porque({ codigo: '6205-2RS' }, { referencia_fabricante: '62052RS' })).toBe('referencia');
    expect(porque({ referencia_fabricante: '62052RS' }, { codigo: '6205-2RS' })).toBe('referencia');
    expect(porque({ codigo: 'A1' }, { codigo: 'a-1' })).toBeNull();
  });

  it('por la descripción, con las mismas medidas y las mismas palabras', () => {
    const mismo: [string, string][] = [
      ['Rodamiento 6205 2RS', 'Rodamiento rígido de bolas 6205-2RS'],
      ['Tornillos M8x20', 'Tornillo M8x20'],
      ['Filtro de aceite', 'Aceite, filtro'],
      ['Junta tórica', 'JUNTAS TÓRICAS'],
    ];
    for (const [a, b] of mismo) expect([a, porque({ descripcion: a }, { descripcion: b })]).toEqual([a, 'descripcion']);
    const otro: [string, string][] = [
      ['Tornillo M8x20', 'Tornillo M8x30'],
      ['Filtro de aceite', 'Filtro de aire'],
      ['Junta', 'Junta tórica'],
      ['Correa A 50', 'Correa B 50'],
      ['6205', '6205'],
      ['', ''],
    ];
    for (const [a, b] of otro) expect([a, porque({ descripcion: a }, { descripcion: b })]).toEqual([a, null]);
  });

  it('la descripción no cuenta si otro dato los distingue', () => {
    const d = { descripcion: 'Rodamiento 6205' };
    expect(porque({ ...d, fabricante: 'SKF' }, { ...d, fabricante: 'FAG' })).toBeNull();
    expect(porque({ ...d, fabricante: 'SKF' }, d)).toBe('descripcion');
    expect(porque({ ...d, referencia_fabricante: '6205-C3' }, { ...d, referencia_fabricante: '6205-2Z' })).toBeNull();
    const guante = { descripcion: 'Guante de nitrilo' };
    expect(porque({ ...guante, talla: '8' }, { ...guante, talla: '9' })).toBeNull();
    expect(porque({ ...guante, talla: '8' }, { ...guante, talla: '8' })).toBe('descripcion');
  });

  it('el aviso nombra tres y dice cuántos más', () => {
    expect(mensajeParecido(['A', 'B', 'C', 'D', 'E'])).toBe(
      'Se parece a A, B, C y 2 más. Si es otro, di en qué se diferencia',
    );
  });
});
