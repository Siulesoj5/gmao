/** Comparar lo que se escribe en la búsqueda con los nombres de las pantallas, y marcar en qué coincide. */

const letra = (c: string): string =>
  c
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Sin tildes, sin mayúsculas y con los signos como espacios. */
export const plano = (t: string): string =>
  letra(t)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** ¿Se convierte una palabra en la otra con un solo cambio (una letra de más, de menos, distinta o dos bailadas)? */
export function casiIgual(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [ra, rb] = [a.slice(i), b.slice(i)];
  return (
    ra.slice(1) === rb.slice(1) ||
    ra.slice(1) === rb ||
    ra === rb.slice(1) ||
    (ra.length > 1 && ra[0] === rb[1] && ra[1] === rb[0] && ra.slice(2) === rb.slice(2))
  );
}

/**
 * Cuánto se parece un destino a lo escrito: 0, su nombre empieza así; 1, todas las palabras empiezan alguna de su
 * nombre; 2, alguna solo está en sus sinónimos; null, no coincide. Con `conErratas` se perdona una letra en las palabras
 * de cinco o más (y entonces nunca es menos de 3).
 */
export function parecido(q: string, nombre: string, sinonimos = '', conErratas = false): number | null {
  const buscado = plano(q);
  if (!buscado) return null;
  const n = plano(nombre);
  if (n.startsWith(buscado)) return 0;
  const [propias, otras] = [n.split(' '), plano(sinonimos).split(' ')];
  const empieza = (p: string) => (x: string) => x.startsWith(p);
  const palabras = buscado.split(' ');
  if (palabras.every((p) => propias.some(empieza(p)))) return 1;
  if (palabras.every((p) => [...propias, ...otras].some(empieza(p)))) return 2;
  if (!conErratas) return null;
  const errata = (p: string) => (x: string) =>
    x.startsWith(p) || (p.length >= 5 && (casiIgual(p, x) || casiIgual(p, x.slice(0, p.length))));
  return palabras.every((p) => [...propias, ...otras].some(errata(p))) ? 3 : null;
}

/** El texto en trozos, con los que coinciden con lo escrito marcados (sin contar tildes ni mayúsculas). */
export function trozos(texto: string, q: string): { texto: string; marcado: boolean }[] {
  const letras = [...texto];
  // Letra a letra para que las posiciones sean las del texto original.
  const comparado = letras.map((c) => letra(c).slice(0, 1) || ' ').join('');
  const marcas = letras.map(() => false);
  const palabras = [...new Set(letra(q).split(/\s+/))].filter((p) => p.length > 1 || /\d/.test(p));
  for (const p of palabras)
    for (let i = comparado.indexOf(p); i >= 0; i = comparado.indexOf(p, i + p.length))
      marcas.fill(true, i, i + p.length);
  const r: { texto: string; marcado: boolean }[] = [];
  letras.forEach((c, i) => {
    const ultimo = r.at(-1);
    if (ultimo && ultimo.marcado === marcas[i]) ultimo.texto += c;
    else r.push({ texto: c, marcado: marcas[i]! });
  });
  return r;
}
