/**
 * Si se puede fiar uno de lo que mide un aparato en el trabajo de cada día, sin base de datos.
 *
 * - Repetir y cambiar de persona: análisis de la varianza cruzado con dos factores al azar. AIAG, «Measurement Systems
 *   Analysis», 4.ª edición (2010), capítulo III, sección B, método ANOVA.
 * - Sesgo: el mismo manual, capítulo III, sección B, método de la muestra independiente, con la t de Student al 95 %.
 * - Límites para decidir: el mismo manual, capítulo II, sección D: menos del 10 % bien, hasta el 30 % según para qué, y
 *   al menos 5 categorías distintas.
 *
 * La estabilidad es un gráfico de control: está en calidad/domain/proceso.ts.
 */

export interface Medida {
  persona: number;
  pieza: number;
  repeticion: number;
  valor: number;
}
export type Veredicto = 'bien' | 'depende' | 'mal';

const media = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

/** Logaritmo de la función gamma, por Lanczos (g = 7, n = 9). */
function lnGamma(z: number): number {
  const c = [
    ...[0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059],
    ...[12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7],
  ];
  const x = z - 1;
  const t = x + 7.5;
  const s = c.slice(1).reduce((a, k, i) => a + k / (x + i + 1), c[0]!);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(s);
}
/** Beta incompleta regularizada, por fracción continua (Lentz). */
function beta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  if (x > (a + 1) / (a + b + 2)) return 1 - beta(1 - x, b, a);
  const frente = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x)) / a;
  const noCero = (v: number) => (Math.abs(v) < 1e-300 ? 1e-300 : v);
  let c = 1;
  let d = 1 / noCero(1 - ((a + b) * x) / (a + 1));
  let h = d;
  for (let m = 1; m < 300; m++) {
    const par = (m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m));
    d = 1 / noCero(1 + par * d);
    c = noCero(1 + par / c);
    h *= d * c;
    const impar = (-(a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1));
    d = 1 / noCero(1 + impar * d);
    c = noCero(1 + impar / c);
    h *= d * c;
    if (Math.abs(d * c - 1) < 1e-14) break;
  }
  return frente * h;
}
/** Probabilidad de pasar de `f` en una F con n1 y n2 grados de libertad. */
export const colaF = (f: number, n1: number, n2: number): number =>
  f <= 0 ? 1 : beta(n2 / (n2 + n1 * f), n2 / 2, n1 / 2);
/** Probabilidad de alejarse más de `t`, por los dos lados, en una t de Student. */
export const colasT = (t: number, gl: number): number => beta(gl / (gl + t * t), gl / 2, 0.5);
/** La t que deja fuera el 5 % entre los dos lados. */
export function t95(gl: number): number {
  let [a, b] = [0, 100];
  for (let i = 0; i < 80; i++) {
    const m = (a + b) / 2;
    if (colasT(m, gl) > 0.05) a = m;
    else b = m;
  }
  return (a + b) / 2;
}

/** Por debajo de esta probabilidad, el resultado cambia según qué persona mide qué pieza. El manual pide un nivel alto. */
export const NIVEL_INTERACCION = 0.25;

export interface Repetir {
  /** Desviaciones típicas: al repetir, entre personas (con la interacción), las dos juntas, entre piezas y en total. */
  repetibilidad: number;
  reproducibilidad: number;
  interaccion: number;
  conjunta: number;
  piezas: number;
  total: number;
  p_interaccion: number;
  /** Lo que pone la medición, sobre todo lo que varía y sobre la tolerancia (6 sigmas). */
  sobre_total: number;
  sobre_tolerancia: number | null;
  categorias: number;
  veredicto: Veredicto;
  /** Con menos de 15 combinaciones de pieza y persona se sabe poco. */
  pocos: boolean;
}

/** `null`: falta alguna medida, o no varía nada y no hay con qué comparar. */
export function repetir(
  ms: readonly Medida[],
  { personas: k, piezas: n, repeticiones: r }: { personas: number; piezas: number; repeticiones: number },
  tolerancia: number | null,
): Repetir | null {
  if (k < 2 || n < 2 || r < 2 || ms.length !== k * n * r) return null;
  const celda = new Map<string, number[]>();
  for (const m of ms) {
    const c = `${m.persona}:${m.pieza}`;
    celda.set(c, [...(celda.get(c) ?? []), m.valor]);
  }
  if (celda.size !== k * n || [...celda.values()].some((c) => c.length !== r)) return null;
  const todo = media(ms.map((m) => m.valor));
  const suma2 = (xs: readonly number[], centro: number) => xs.reduce((s, x) => s + (x - centro) ** 2, 0);
  const de = (que: 'persona' | 'pieza', cuantas: number) =>
    Array.from({ length: cuantas }, (_, i) => media(ms.filter((m) => m[que] === i).map((m) => m.valor)));
  const sPiezas = k * r * suma2(de('pieza', n), todo);
  const sPersonas = n * r * suma2(de('persona', k), todo);
  const sError = [...celda.values()].reduce((s, c) => s + suma2(c, media(c)), 0);
  const sTotal = suma2(
    ms.map((m) => m.valor),
    todo,
  );
  if (!(sTotal > 0)) return null;
  const sInter = Math.max(0, sTotal - sPiezas - sPersonas - sError);
  const [gInter, gError] = [(n - 1) * (k - 1), n * k * (r - 1)];
  const [mPiezas, mPersonas, mInter, mError] = [
    ...[sPiezas / (n - 1), sPersonas / (k - 1), sInter / gInter, sError / gError],
  ] as [number, number, number, number];
  // Si al repetir sale siempre lo mismo, cualquier interacción cuenta.
  const p_interaccion = mError > 0 ? colaF(mInter / mError, gInter, gError) : mInter > 1e-12 * sTotal ? 0 : 1;
  const hay = p_interaccion < NIVEL_INTERACCION;
  const v = (x: number) => Math.max(0, x);
  const error = hay ? mError : (sInter + sError) / (gInter + gError);
  const contra = hay ? mInter : error;
  const interaccion = hay ? v((mInter - mError) / r) : 0;
  const personas = v((mPersonas - contra) / (n * r)) + interaccion;
  const piezas = v((mPiezas - contra) / (k * r));
  const conjunta = error + personas;
  const total = conjunta + piezas;
  const sobre_total = 100 * Math.sqrt(conjunta / total);
  const sobre_tolerancia = tolerancia === null ? null : (600 * Math.sqrt(conjunta)) / tolerancia;
  // Sin variación al medir no hay límite: se para en un número grande para que se pueda enviar.
  const categorias = conjunta > 0 ? Math.min(999, Math.floor(1.41 * Math.sqrt(piezas / conjunta))) : 999;
  // Con tolerancia se mira si sirve para aceptar piezas; sin ella, si distingue unas de otras.
  const pct = sobre_tolerancia ?? sobre_total;
  const veredicto: Veredicto =
    pct > 30 || (tolerancia === null && categorias < 2)
      ? 'mal'
      : pct < 10 && (tolerancia !== null || categorias >= 5)
        ? 'bien'
        : 'depende';
  return {
    ...{ repetibilidad: Math.sqrt(error), reproducibilidad: Math.sqrt(personas), interaccion: Math.sqrt(interaccion) },
    ...{ conjunta: Math.sqrt(conjunta), piezas: Math.sqrt(piezas), total: Math.sqrt(total), p_interaccion },
    ...{ sobre_total, sobre_tolerancia, categorias, veredicto, pocos: n * k < 15 },
  };
}

export interface Sesgo {
  media: number;
  sesgo: number;
  desviacion: number;
  t: number | null;
  p: number;
  /** Entre dónde está el sesgo, al 95 %. */
  desde: number;
  hasta: number;
  /** «mal»: se desvía siempre hacia el mismo lado, y no es casualidad. */
  veredicto: Exclude<Veredicto, 'depende'>;
  pocos: boolean;
}

/** Medir muchas veces algo que se sabe cuánto mide. El manual pide al menos 10 veces. */
export function sesgo(valores: readonly number[], referencia: number): Sesgo | null {
  const n = valores.length;
  if (n < 3) return null;
  const m = media(valores);
  const b = Number((m - referencia).toPrecision(9));
  const s = Math.sqrt(valores.reduce((a, x) => a + (x - m) ** 2, 0) / (n - 1));
  const e = s / Math.sqrt(n);
  // Si siempre marca lo mismo no hay casualidad: o clava la referencia o se desvía.
  const igual = !(e > 1e-12 * Math.max(1, Math.abs(m)));
  const t = igual ? null : b / e;
  const ancho = igual ? 0 : t95(n - 1) * e;
  const p = t === null ? (b === 0 ? 1 : 0) : colasT(Math.abs(t), n - 1);
  return {
    ...{ media: m, sesgo: b, desviacion: igual ? 0 : s, t, p, desde: b - ancho, hasta: b + ancho },
    ...{ veredicto: b - ancho <= 0 && b + ancho >= 0 ? 'bien' : 'mal', pocos: n < 10 },
  };
}
