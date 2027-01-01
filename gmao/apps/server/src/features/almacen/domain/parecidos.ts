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

/** Busca entre los que hay; los que se van añadiendo (las filas de una hoja) también cuentan para los siguientes. */
export class Parecidos<T extends Comparable> {
  private readonly hay: { x: T; h: Huella }[];
  constructor(existentes: readonly T[]) {
    this.hay = existentes.map((x) => ({ x, h: huella(x) }));
  }
  poner(x: T): void {
    this.hay.push({ x, h: huella(x) });
  }
  /** Primero los del mismo código, luego los de la misma referencia y luego los de la misma descripción. */
  buscar(x: Comparable): { x: T; porque: Porque }[] {
    const h = huella(x);
    const orden: Porque[] = ['codigo', 'referencia', 'descripcion'];
    return this.hay
      .flatMap((o) => {
        const p = porque(h, o.h);
        return p ? [{ x: o.x, porque: p }] : [];
      })
      .sort((a, b) => orden.indexOf(a.porque) - orden.indexOf(b.porque));
  }
}

/** El aviso al que hay que contestar para seguir. */
export const mensajeParecido = (codigos: readonly string[]): string =>
  `Se parece a ${codigos.slice(0, 3).join(', ')}${codigos.length > 3 ? ` y ${String(codigos.length - 3)} más` : ''}. Si es otro, di en qué se diferencia`;
