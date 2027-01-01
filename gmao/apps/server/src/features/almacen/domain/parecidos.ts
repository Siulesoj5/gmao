import { normalizar } from '../../maestros/domain/normalizar.ts';

/**
 * Repuestos que pueden ser el mismo escrito de otra manera, para mirarlos antes de dar otro de alta. Solo avisa: quien
 * lo da de alta puede seguir diciendo en qué se diferencia. Se parecen cuando:
 * - el código o la referencia son iguales sin contar guiones, espacios ni mayúsculas («6205-2RS» y «6205 2rs»);
 * - la descripción dice lo mismo: los mismos números y medidas, y todas las palabras de la más corta en la otra.
 *
 * No se avisa por la descripción si hay un dato que los distingue: otro fabricante, otra referencia u otra talla. De
 * las equivalencias entre marcas ya se ocupa la lista de equivalentes.
 */
export interface Comparable {
  codigo: string;
  descripcion: string;
  fabricante: string;
  referencia_fabricante: string;
  talla: string;
}
export type Porque = 'codigo' | 'referencia' | 'descripcion';

/** Una letra suelta sí distingue: la «A» de «Correa A 50» es su perfil. */
const VACIAS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'en', 'por', 'para', 'con']);
/** Solo letras y números. Una clave de menos de 3 no distingue nada («12», «A1»). */
const clave = (t: string) => {
  const k = normalizar(t).replace(/ /g, '');
  return k.length >= 3 ? k : '';
};
/** El plural no distingue: «tornillos» y «tornillo». */
const singular = (p: string) => (p.length > 4 ? p.replace(/(?<=[^aeiou])es$|s$/, '') : p);

function huella(x: Comparable) {
  const partes = normalizar(x.descripcion)
    .split(' ')
    .filter((p) => p && !VACIAS.has(p));
  return {
    codigo: clave(x.codigo),
    referencia: clave(x.referencia_fabricante),
    fabricante: normalizar(x.fabricante),
    talla: normalizar(x.talla),
    medidas: [...new Set(partes.filter((p) => /\d/.test(p)))].sort().join(' '),
    palabras: new Set(partes.filter((p) => !/\d/.test(p)).map(singular)),
  };
}
type Huella = ReturnType<typeof huella>;

const distintos = (a: string, b: string) => a !== '' && b !== '' && a !== b;

function porque(a: Huella, b: Huella): Porque | null {
  if (distintos(a.talla, b.talla)) return null;
  if (a.codigo && a.codigo === b.codigo) return 'codigo';
  const otroFabricante = distintos(a.fabricante, b.fabricante);
  if (!otroFabricante && a.referencia && (a.referencia === b.referencia || a.referencia === b.codigo))
    return 'referencia';
  if (!otroFabricante && b.referencia && b.referencia === a.codigo) return 'referencia';
  if (otroFabricante || distintos(a.referencia, b.referencia) || a.medidas !== b.medidas) return null;
  const [corta, larga] = a.palabras.size <= b.palabras.size ? [a.palabras, b.palabras] : [b.palabras, a.palabras];
  if (!corta.size || ![...corta].every((p) => larga.has(p))) return null;
  // Sin medidas que lo confirmen, «Junta» no es lo mismo que «Junta tórica»: tienen que decir lo mismo.
  return a.medidas || corta.size === larga.size ? 'descripcion' : null;
}

/** Por dónde buscar: dos que se parecen comparten siempre una de estas llaves, y así no se mira el catálogo entero. */
const llaves = (h: Huella) => [
  ...[h.codigo, h.referencia].filter(Boolean).map((k) => `k ${k}`),
  h.medidas ? `m ${h.medidas}` : `p ${[...h.palabras].sort().join(' ')}`,
];
const ORDEN: Porque[] = ['codigo', 'referencia', 'descripcion'];

/** Busca entre los que hay; los que se van añadiendo (las filas de una hoja) también cuentan para los siguientes. */
export class Parecidos<T extends Comparable> {
  private readonly hay = new Map<string, { x: T; h: Huella; n: number }[]>();
  private n = 0;
  constructor(existentes: readonly T[] = []) {
    for (const x of existentes) this.poner(x);
  }
  poner(x: T): void {
    const h = huella(x);
    const o = { x, h, n: this.n++ };
    for (const k of new Set(llaves(h))) {
      const l = this.hay.get(k);
      if (l) l.push(o);
      else this.hay.set(k, [o]);
    }
  }
  /** Primero los del mismo código, luego los de la misma referencia y luego los de la misma descripción. */
  buscar(x: Comparable): { x: T; porque: Porque }[] {
    const h = huella(x);
    return [...new Set(llaves(h).flatMap((k) => this.hay.get(k) ?? []))]
      .flatMap((o) => {
        const p = porque(h, o.h);
        return p ? [{ x: o.x, porque: p, n: o.n }] : [];
      })
      .sort((a, b) => ORDEN.indexOf(a.porque) - ORDEN.indexOf(b.porque) || a.n - b.n)
      .map(({ x: y, porque: p }) => ({ x: y, porque: p }));
  }
}

/** Las parejas que se parecen dentro del catálogo: `a` es la que estaba antes. */
export function parejas<T extends Comparable>(todos: readonly T[]): { a: T; b: T; porque: Porque }[] {
  const vistos = new Parecidos<T>();
  return todos
    .flatMap((b) => {
      const l = vistos.buscar(b).map((o) => ({ a: o.x, b, porque: o.porque }));
      vistos.poner(b);
      return l;
    })
    .sort((x, y) => ORDEN.indexOf(x.porque) - ORDEN.indexOf(y.porque));
}

/** El aviso al que hay que contestar para seguir. */
export const mensajeParecido = (codigos: readonly string[]): string =>
  `Se parece a ${codigos.slice(0, 3).join(', ')}${codigos.length > 3 ? ` y ${String(codigos.length - 3)} más` : ''}. Si es otro, di en qué se diferencia`;
