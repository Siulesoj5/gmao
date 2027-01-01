import type { Respuesta } from '#lib/api/client.ts';

/** Filtrar los repuestos de una familia por lo que miden, sin pantalla (ADR 0189). */
export type Familia = Respuesta<'/api/almacen/familias/{familia}/articulos'>;
export type Articulo = Familia['articulos'][number];
export interface Filtro {
  /** Lo escrito en los textos, o la opción elegida. */
  es: string;
  desde: number | null;
  hasta: number | null;
}
export const sinFiltro = (): Filtro => ({ es: '', desde: null, hasta: null });
const llano = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

export const valorDe = (a: Articulo, clave: string): string | null =>
  a.valores.find((v) => v.clave === clave)?.valor ?? null;

/** Al que le falta un dato por el que se filtra no sale: no se sabe si vale. */
export function filtrar(
  f: Familia,
  filtros: Readonly<Record<string, Filtro>>,
  q: { texto: string; fabricante: string; incompletos: boolean },
): Articulo[] {
  const palabras = llano(q.texto).split(/\s+/).filter(Boolean);
  return f.articulos.filter((a) => {
    const todo = llano(`${a.codigo} ${a.descripcion} ${a.referencia_fabricante}`);
    if (!palabras.every((p) => todo.includes(p))) return false;
    if (q.fabricante && a.fabricante !== q.fabricante) return false;
    if (q.incompletos && !a.faltan) return false;
    return f.campos.every((c) => {
      const x = filtros[c.clave];
      if (!x || (!x.es && x.desde === null && x.hasta === null)) return true;
      const v = valorDe(a, c.clave);
      if (v === null) return false;
      if (c.tipo === 'numero')
        return (x.desde === null || Number(v) >= x.desde) && (x.hasta === null || Number(v) <= x.hasta);
      return c.tipo === 'texto' ? llano(v).includes(llano(x.es)) : v === x.es;
    });
  });
}
