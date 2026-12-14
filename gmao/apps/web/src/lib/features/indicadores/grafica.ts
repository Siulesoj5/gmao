/**
 * Geometría del diagrama de Pareto, sin DOM: así se prueba sola.
 *
 * Un solo eje vertical, de 0 a 100 %: las barras son el porcentaje de cada categoría sobre el total y la línea, el
 * porcentaje acumulado. Así no hace falta un segundo eje (el valor absoluto de cada barra sale en la etiqueta, el
 * recuadro al pasar por encima y la tabla).
 */

export interface BarraPareto {
  clave: string;
  valor: number;
  porcentaje: number;
  acumulado: number;
}

export interface Medidas {
  ancho: number;
  alto: number;
  margen: { arriba: number; derecha: number; abajo: number; izquierda: number };
}

export const MEDIDAS: Medidas = {
  ancho: 720,
  alto: 320,
  margen: { arriba: 16, derecha: 56, abajo: 40, izquierda: 44 },
};

/** Las barras no pasan de 24 px de grosor, aunque haya sitio: el resto es aire. */
export const GROSOR_MAX = 24;
/** Radio del extremo redondeado de cada barra (la base queda recta). */
export const RADIO = 4;

export interface BarraDibujada extends BarraPareto {
  /** La franja entera de la categoría: es la zona que reacciona al ratón. */
  franja: { x: number; ancho: number };
  x: number;
  y: number;
  ancho: number;
  alto: number;
  /** Centro horizontal: donde va el punto de la línea del acumulado. */
  cx: number;
  /** Altura del punto del acumulado. */
  cy: number;
  path: string;
}

/** Trazado de una barra con las esquinas de arriba redondeadas y la base recta. */
export function trazadoBarra(x: number, y: number, ancho: number, alto: number, radio = RADIO): string {
  const base = y + alto;
  const r = Math.max(0, Math.min(radio, ancho / 2, alto));
  return `M${x},${base}V${y + r}Q${x},${y} ${x + r},${y}H${x + ancho - r}Q${x + ancho},${y} ${x + ancho},${y + r}V${base}Z`;
}

export function geometriaPareto(barras: readonly BarraPareto[], m: Medidas = MEDIDAS) {
  const izq = m.margen.izquierda;
  const arriba = m.margen.arriba;
  const anchoUtil = m.ancho - izq - m.margen.derecha;
  const altoUtil = m.alto - arriba - m.margen.abajo;
  const y = (pct: number) => arriba + altoUtil * (1 - pct / 100);
  const franja = barras.length ? anchoUtil / barras.length : anchoUtil;
  const grosor = Math.min(GROSOR_MAX, franja * 0.6);

  const dibujadas: BarraDibujada[] = barras.map((b, i) => {
    const x0 = izq + i * franja;
    const cx = x0 + franja / 2;
    const top = y(b.porcentaje);
    const alto = arriba + altoUtil - top;
    const x = cx - grosor / 2;
    return {
      ...b,
      franja: { x: x0, ancho: franja },
      x,
      y: top,
      ancho: grosor,
      alto,
      cx,
      cy: y(b.acumulado),
      path: trazadoBarra(x, top, grosor, alto),
    };
  });

  return {
    barras: dibujadas,
    linea: dibujadas.map((b) => `${b.cx},${b.cy}`).join(' '),
    marcas: [0, 25, 50, 75, 100].map((v) => ({ valor: v, y: y(v) })),
    /** La referencia del 80 %: las categorías a su izquierda son «los pocos vitales». */
    y80: y(80),
    base: arriba + altoUtil,
    izquierda: izq,
    derecha: m.ancho - m.margen.derecha,
  };
}

/** Cuántas categorías hacen falta para llegar al 80 % del total (las que hay que atacar primero). */
export const vitales = (barras: readonly BarraPareto[]): number => {
  const i = barras.findIndex((b) => b.acumulado >= 80);
  return i === -1 ? barras.length : i + 1;
};

/** Texto corto para el eje: lo que cabe en la franja, con «…» si no cabe. Unos 7 px por letra a 12 px. */
export function recortar(texto: string, anchoPx: number): string {
  const cabe = Math.max(3, Math.floor(anchoPx / 7));
  return texto.length <= cabe ? texto : `${texto.slice(0, cabe - 1)}…`;
}
