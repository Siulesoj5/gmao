/**
 * Cuánto se va a gastar de un repuesto, por lo que se gastó. Sin base de datos.
 *
 * - El tipo de consumo sale de cada cuántos meses se gasta (ADI) y de lo que varían las cantidades (CV²), con los
 *   cortes 1,32 y 0,49 de Syntetos, Boylan y Croston, «On the categorization of demand patterns», Journal of the
 *   Operational Research Society 56 (2005), 495-503.
 * - Para lo que se gasta de vez en cuando, el método de Croston corregido (SBA): (1 − α/2)·z/p, de Syntetos y Boylan,
 *   «The accuracy of intermittent demand estimates», International Journal of Forecasting 21 (2005), 303-314.
 * - Cada método se prueba con los últimos meses, previendo cada uno solo con los de antes, y se usa el de menor raíz del
 *   error cuadrático medio. No el error medio absoluto: con muchos meses a cero, lo gana prever siempre cero.
 */
export const METODOS = ['media_12', 'media_3', 'suavizado', 'croston'] as const;
export type Metodo = (typeof METODOS)[number];
export const PATRONES = ['regular', 'intermitente', 'variable', 'irregular'] as const;
export type Patron = (typeof PATRONES)[number];

const ALFA_SUAVIZADO = 0.2;
const ALFA_CROSTON = 0.1;
const ADI_CORTE = 1.32;
const CV2_CORTE = 0.49;
/** Con menos meses no se puede comprobar cuánto se equivoca. */
export const MESES_MINIMOS = 6;
/** Los últimos meses con que se prueba cada método. */
const MESES_DE_PRUEBA = 6;

const media = (l: readonly number[]) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : 0);

export function patronDe(meses: readonly number[]): Patron | null {
  const con = meses.filter((x) => x > 0);
  if (!con.length) return null;
  const m = media(con);
  const cv2 = media(con.map((x) => (x - m) ** 2)) / m ** 2;
  const aRatos = meses.length / con.length >= ADI_CORTE;
  if (cv2 >= CV2_CORTE) return aRatos ? 'irregular' : 'variable';
  return aRatos ? 'intermitente' : 'regular';
}

function croston(meses: readonly number[]): number {
  let z = 0;
  let p = 0;
  let desde = 0;
  for (const x of meses) {
    desde++;
    if (x <= 0) continue;
    [z, p] = z ? [z + ALFA_CROSTON * (x - z), p + ALFA_CROSTON * (desde - p)] : [x, desde];
    desde = 0;
  }
  return p ? (1 - ALFA_CROSTON / 2) * (z / p) : 0;
}

/** Lo que se prevé gastar al mes, del mes más antiguo al último. */
export function prever(metodo: Metodo, meses: readonly number[]): number {
  if (!meses.length) return 0;
  if (metodo === 'media_12') return media(meses.slice(-12));
  if (metodo === 'media_3') return media(meses.slice(-3));
  if (metodo === 'croston') return croston(meses);
  return meses.slice(1).reduce((n, x) => n + ALFA_SUAVIZADO * (x - n), meses[0]!);
}

/** Cuánto se habría equivocado el método en los últimos meses, en unidades al mes. */
export function errorDe(metodo: Metodo, meses: readonly number[]): number | null {
  if (meses.length < MESES_MINIMOS) return null;
  const n = Math.min(MESES_DE_PRUEBA, meses.length - 3);
  const fallos = meses.slice(-n).map((x, i) => (x - prever(metodo, meses.slice(0, meses.length - n + i))) ** 2);
  return Math.sqrt(media(fallos));
}

/** El método que menos se ha equivocado; si empatan, el más sencillo. Con pocos meses, la media. */
export function previsionDe(meses: readonly number[]) {
  const metodos = METODOS.map((metodo) => ({
    metodo,
    al_mes: prever(metodo, meses),
    error: errorDe(metodo, meses),
  }));
  const mejor = metodos.reduce((a, b) => ((b.error ?? Infinity) < (a.error ?? Infinity) - 1e-9 ? b : a));
  return { ...mejor, patron: patronDe(meses), metodos };
}

export interface Politica {
  /** Se pide al llegar a esta cantidad. */
  punto: number;
  /** Cuánto se pide cada vez. */
  cantidad: number;
}

/**
 * Qué habría pasado con lo que se gastó cada día si se hubiera pedido así. Se empieza recién repuesto (punto +
 * cantidad), se pide cuando lo que hay y lo que viene de camino no pasa del punto, y el pedido llega `plazo` días
 * después. Lo que falta se entrega en cuanto llega.
 */
export function simular(porDia: readonly number[], plazo: number, p: Politica) {
  const llegadas = new Map<number, number>();
  let hay = p.punto + p.cantidad;
  let camino = 0;
  let pedidos = 0;
  let dias_sin = 0;
  let falto = 0;
  let suma = 0;
  porDia.forEach((gasto, dia) => {
    const llega = llegadas.get(dia) ?? 0;
    camino -= llega;
    hay += llega;
    // `hay` en negativo es lo que se debe a las órdenes.
    if (gasto > 0) falto += Math.max(0, gasto - Math.max(0, hay));
    hay -= gasto;
    if (hay < -1e-9) dias_sin++;
    suma += Math.max(0, hay);
    if (hay + camino <= p.punto) {
      const veces = Math.floor((p.punto - hay - camino) / p.cantidad) + 1;
      const pide = veces * p.cantidad;
      llegadas.set(dia + Math.max(1, plazo), pide);
      camino += pide;
      pedidos++;
    }
  });
  return { ...p, media: porDia.length ? suma / porDia.length : 0, dias_sin, falto, pedidos };
}
