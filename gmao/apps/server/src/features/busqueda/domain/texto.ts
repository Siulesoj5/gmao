/**
 * El texto de la búsqueda general, comparado como lo haría una persona: sin tildes, sin mayúsculas y sin los signos que
 * separan los códigos. «TOR-04», «tor 04» y «tor04» encuentran la misma máquina, y «averia», «avería».
 */

/** Signos que no cuentan: los de los códigos y las referencias. */
const SIGNOS = ['-', '.', '/', '_'] as const;

/**
 * Letras con tilde, diéresis o cedilla que aparecen en castellano, valenciano y nombres de fabricantes. No están todas
 * las posibles a propósito: cada una anida una función más en la consulta, y D1 limita esa profundidad.
 */
const LETRAS: Record<string, string> = {
  a: 'áàäÁÀÄ',
  e: 'éèÉÈ',
  i: 'íïÍÏ',
  o: 'óòöÓÒÖ',
  u: 'úüÚÜ',
  n: 'ñÑ',
  c: 'çÇ',
};

const CAMBIOS: readonly (readonly [string, string])[] = [
  ...Object.entries(LETRAS).flatMap(([a, de]) => [...de].map((x) => [x, a] as const)),
  ...SIGNOS.map((s) => [s, ''] as const),
];

/** El texto tal como se compara. Hace lo mismo que `sqlPlano` en la base de datos. */
export const plano = (t: string): string => {
  let r = t.normalize('NFC').toLowerCase();
  for (const [de, a] of CAMBIOS) r = r.replaceAll(de, a);
  return r;
};

/** La misma transformación escrita en SQL (SQLite solo pasa a minúsculas las letras sin tilde). */
export const sqlPlano = (expresion: string): string =>
  CAMBIOS.reduce((sql, [de, a]) => `replace(${sql}, '${de}', '${a}')`, `lower(${expresion})`);

/** Más palabras no afinan la búsqueda y sí la encarecen. */
const MAX_PALABRAS = 6;

/** Las palabras que tienen que estar todas en el resultado, en cualquier orden. */
export const palabras = (q: string): string[] =>
  [...new Set(plano(q).split(/\s+/).filter(Boolean))].slice(0, MAX_PALABRAS);

/** Con una sola letra saldría casi todo; con una cifra, no: puede ser el número de una orden. */
export const sePuedeBuscar = (q: string): boolean => {
  const t = plano(q).trim();
  return t.length >= 2 || /^\d$/.test(t);
};

/** El número que se pide («128», «#128», «orden 128», «ot-128»), o null si no se busca un número. */
export function numeroPedido(q: string, nombres: readonly string[]): number | null {
  const m = new RegExp(`^(?:${nombres.join('|')})?\\s*(?:n?º|#)?\\s*(\\d{1,9})$`).exec(plano(q).trim());
  return m ? Number(m[1]) : null;
}
