import type { VersionControl } from './controles.ts';

/**
 * Curva característica de operación (OC) de un plan de muestreo por atributos (ISO 2859-1; D. C. Montgomery, «Control
 * estadístico de la calidad»): cada cuánto se acepta lo que llega según lo malo que venga.
 *
 * - Si se sabe cuántas hay y se mira más de una de cada diez, hipergeométrica: sacar una pieza cambia lo que queda.
 * - Si no, binomial. Y si se cuentan fallos en vez de piezas, Poisson, con `p` como fallos por pieza.
 */
export type Etapa = VersionControl['muestreo']['filas'][number]['mas'][number];
export type Cuenta = VersionControl['muestreo']['cuenta'];
export type Metodo = 'binomial' | 'hipergeometrica' | 'poisson';

const cuantas = (etapas: readonly Etapa[]) => etapas.reduce((s, e) => s + e.n, 0);
export const metodo = (etapas: readonly Etapa[], cuenta: Cuenta, hay: number | null): Metodo =>
  cuenta === 'fallos' ? 'poisson' : hay !== null && cuantas(etapas) > hay / 10 ? 'hipergeometrica' : 'binomial';

const LF = [0];
/** Logaritmo del factorial: con piezas a cientos, el factorial no cabe. */
function lf(n: number): number {
  for (let i = LF.length; i <= n; i++) LF.push(LF[i - 1]! + Math.log(i));
  return LF[n]!;
}
const comb = (n: number, k: number) => (k < 0 || k > n ? -Infinity : lf(n) - lf(k) - lf(n - k));
const binomial = (n: number, k: number, p: number) =>
  p <= 0
    ? Number(k === 0)
    : p >= 1
      ? Number(k === n)
      : Math.exp(comb(n, k) + k * Math.log(p) + (n - k) * Math.log1p(-p));
const hiper = (hay: number, malas: number, n: number, k: number) =>
  Math.exp(comb(malas, k) + comb(hay - malas, n - k) - comb(hay, n));
const poisson = (m: number, k: number) => (m <= 0 ? Number(k === 0) : Math.exp(k * Math.log(m) - m - lf(k)));

/** Probabilidad de aceptar, con una parte `p` de malas (o `p` fallos por pieza). */
export function aceptar(etapas: readonly Etapa[], p: number, cual: Metodo, hay = 0): number {
  const malas = Math.round(p * hay);
  let vistas = 0;
  let pa = 0;
  // Con cuántas malas se llega a cada tanda, y con qué probabilidad.
  let van = new Map([[0, 1]]);
  for (const e of etapas) {
    const siguen = new Map<number, number>();
    for (const [d, q] of van)
      for (let k = 0; d + k < e.re && (cual === 'poisson' || k <= e.n); k++) {
        const r =
          q *
          (cual === 'poisson'
            ? poisson(e.n * p, k)
            : cual === 'binomial'
              ? binomial(e.n, k, p)
              : hiper(hay - vistas, malas - d, e.n, k));
        if (d + k <= e.ac) pa += r;
        else siguen.set(d + k, (siguen.get(d + k) ?? 0) + r);
      }
    van = siguen;
    vistas += e.n;
  }
  return Math.min(1, pa);
}

/** Lo peor que puede venir para que se acepte, al menos, con esa probabilidad. */
export function calidadCon(etapas: readonly Etapa[], pa: number, cual: Metodo, hay = 0): number {
  if (cual === 'hipergeometrica') {
    let d = 0;
    while (d < hay && aceptar(etapas, (d + 1) / hay, cual, hay) >= pa - 1e-9) d++;
    return d / hay;
  }
  let [a, b] = [0, cual === 'poisson' ? 1000 : 1];
  for (let i = 0; i < 60; i++) {
    const m = (a + b) / 2;
    if (aceptar(etapas, m, cual) >= pa) a = m;
    else b = m;
  }
  return a;
}

/** Puntos para dibujarla, hasta donde ya casi nunca se acepta. */
export function curva(etapas: readonly Etapa[], cual: Metodo, hay = 0): { p: number; pa: number }[] {
  const fin = Math.min(cual === 'poisson' ? Infinity : 1, calidadCon(etapas, 0.01, cual, hay) * 1.15 || 1);
  const ps =
    cual === 'hipergeometrica'
      ? Array.from({ length: Math.ceil(fin * hay) + 1 }, (_, d) => d / hay).filter((_, i, l) => {
          return i % Math.ceil(l.length / 80) === 0 || i === l.length - 1;
        })
      : Array.from({ length: 61 }, (_, i) => (fin * i) / 60);
  return ps.filter((p) => cual === 'poisson' || p <= 1).map((p) => ({ p, pa: aceptar(etapas, p, cual, hay) }));
}
