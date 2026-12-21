/** Comparar y buscar textos como lo haría una persona: sin tildes, sin mayúsculas y sin signos. */
export const normalizar = (t: string): string =>
  t
    .normalize('NFD')
    .replace(/(?!\u0303)[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** ¿Está en `texto` todo lo que se busca? Cada palabra por separado y en cualquier orden. */
export function contiene(texto: string, busca: string): boolean {
  const t = normalizar(texto);
  return normalizar(busca)
    .split(' ')
    .every((p) => t.includes(p));
}

/** Cuántas letras hay que cambiar, poner o quitar para pasar de `a` a `b` (distancia de Levenshtein). */
export function distancia(a: string, b: string): number {
  let fila = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i];
    for (let j = 1; j <= b.length; j++)
      nueva.push(Math.min(fila[j]! + 1, nueva[j - 1]! + 1, fila[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)));
    fila = nueva;
  }
  return fila[b.length]!;
}

/** Las palabras que dicen algo, sin el plural: «Trabajos en alturas» → trabajo, altura. */
const raices = (n: string): string[] =>
  n
    .split(' ')
    .filter((p) => p.length > 3)
    .map((p) => p.replace(/(?<=[^aeiou])es$|s$/, ''));
/** ¿Están todas las palabras de uno en el otro? Con una sola no basta: «Trabajos» no dice nada. */
function mismasPalabras(a: string, b: string): boolean {
  const [corta, larga] = [raices(a), raices(b)].sort((x, y) => x.length - y.length) as [string[], string[]];
  return corta.length > 1 && corta.every((p) => larga.includes(p));
}

/** Los que ya existen y seguramente son lo mismo que se está escribiendo (igual, uno dentro del otro, las mismas palabras o una errata). */
export function parecidos<T>(nombre: string, lista: readonly T[], de: (x: T) => string, max = 4): T[] {
  const n = normalizar(nombre);
  if (n.length < 3) return lista.filter((x) => n && normalizar(de(x)) === n).slice(0, max);
  const nota = (x: T): number => {
    const e = normalizar(de(x));
    if (e === n) return 0;
    if (e.length >= 3 && (e.includes(n) || n.includes(e))) return 1;
    if (mismasPalabras(e, n)) return 2;
    return n.length >= 5 && distancia(e, n) <= 2 ? 3 : 9;
  };
  return lista
    .map((x) => ({ x, p: nota(x) }))
    .filter((r) => r.p < 9)
    .sort((a, b) => a.p - b.p)
    .slice(0, max)
    .map((r) => r.x);
}
