/** Códigos de máquinas, repuestos, tablas maestras…: proponer uno libre y no repetir los que ya hay. */
import { normalizar } from './texto.ts';

export const CODIGO_VALIDO = /^[A-Z0-9][A-Z0-9._-]*$/i;

/**
 * El siguiente de una serie: con TOR-01 y TOR-02, al escribir «TOR» propone TOR-03. Sin nada escrito, el siguiente de
 * la serie más usada, solo si la siguen más de la mitad de los códigos. Null si no hay ninguna serie que seguir.
 */
export function siguienteCodigo(codigos: readonly string[], escrito = ''): string | null {
  const series = new Map<string, { n: number; max: number; ancho: number }>();
  for (const c of codigos) {
    const m = /^(.*?)(\d{1,9})$/.exec(c.toUpperCase());
    if (!m || !m[1]) continue;
    const s = series.get(m[1]) ?? { n: 0, max: 0, ancho: 0 };
    s.n++;
    s.max = Math.max(s.max, Number(m[2]));
    s.ancho = Math.max(s.ancho, m[2]!.length);
    series.set(m[1], s);
  }
  const base = escrito
    .trim()
    .toUpperCase()
    .replace(/[-._]?\d*$/, '');
  const posibles = [...series].filter(([p, s]) => (base ? p.replace(/[-._]$/, '') === base : s.n > codigos.length / 2));
  const mejor = posibles.sort((a, b) => b[1].n - a[1].n)[0];
  return mejor ? mejor[0] + String(mejor[1].max + 1).padStart(mejor[1].ancho, '0') : null;
}

const VACIAS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'en', 'y', 'o', 'a', 'al', 'para', 'por', 'con', 'un']);

/** Un código libre a partir del nombre: «Trabajos en espacios confinados» → TRAB-ESPA-CONF. */
export function codigoDeNombre(nombre: string, ocupados: readonly string[], max = 20): string {
  const palabras = normalizar(nombre)
    .replaceAll('ñ', 'n')
    .replace(/[^a-z0-9 ]/g, '')
    .split(' ')
    .filter((p) => p && !VACIAS.has(p));
  if (!palabras.length) return '';
  const largo = palabras.length === 1 ? 8 : max >= 14 ? 4 : 3;
  const base = palabras
    .slice(0, 3)
    .map((p) => p.slice(0, largo))
    .join('-')
    .toUpperCase()
    .slice(0, max);
  const usados = new Set(ocupados.map((c) => c.toUpperCase()));
  let codigo = base;
  for (let n = 2; usados.has(codigo); n++) codigo = `${base.slice(0, max - String(n).length - 1)}-${n}`;
  return codigo;
}
