/**
 * Diagrama Jack-knife (Knights, P. F., 2001. «Rethinking Pareto analysis: maintenance applications of logarithmic
 * scatterplots». Journal of Quality in Maintenance Engineering, 7(4), 252-263).
 *
 * Cada categoría (máquina, elemento, modo…) es un punto: en horizontal, su número de averías n; en vertical, su tiempo
 * medio de reparación MTTR = D / n (D, horas de parada). Las dos escalas son logarítmicas, así que las curvas de igual
 * parada (n · MTTR = D) son rectas de pendiente −1. Los límites que reparten el plano en cuatro son:
 *   - límite de MTTR: la parada total entre las averías totales, ΣD / Σn;
 *   - límite de averías: las averías totales entre el número de categorías, Σn / N.
 * Por encima del límite de MTTR, las averías son «agudas» (largas); a la derecha del de averías, «crónicas» (frecuentes).
 */

export type Cuadrante = 'agudo-cronico' | 'agudo' | 'cronico' | 'controlado';

export interface PuntoJackknife {
  clave: string;
  n: number;
  parada: number;
  mttr: number;
  cuadrante: Cuadrante;
}

export interface Jackknife {
  puntos: PuntoJackknife[];
  limiteMttr: number;
  limiteN: number;
}

/** Junta el Pareto por número y el Pareto por horas de parada de la misma dimensión y periodo. */
export function jackknife(
  numero: readonly { clave: string; valor: number }[],
  parada: readonly { clave: string; valor: number }[],
): Jackknife {
  const horas = new Map(parada.map((b) => [b.clave, b.valor]));
  const base = numero
    .filter((b) => b.valor > 0)
    .map((b) => ({ clave: b.clave, n: b.valor, parada: horas.get(b.clave) ?? 0 }));
  const totalN = base.reduce((s, p) => s + p.n, 0);
  const totalD = base.reduce((s, p) => s + p.parada, 0);
  const limiteMttr = totalN ? totalD / totalN : 0;
  const limiteN = base.length ? totalN / base.length : 0;
  const puntos = base.map((p) => {
    const mttr = p.parada / p.n;
    const agudo = mttr > limiteMttr;
    const cronico = p.n > limiteN;
    const cuadrante: Cuadrante =
      agudo && cronico ? 'agudo-cronico' : agudo ? 'agudo' : cronico ? 'cronico' : 'controlado';
    return { ...p, mttr, cuadrante };
  });
  return { puntos, limiteMttr, limiteN };
}

/** Escala logarítmica de [min, max] a [a, b] píxeles. Los valores ≤ 0 se llevan al mínimo. */
export function escalaLog(min: number, max: number, a: number, b: number) {
  const l0 = Math.log10(min);
  const l1 = Math.log10(max);
  return (v: number) => a + ((Math.log10(Math.max(v, min)) - l0) / (l1 - l0 || 1)) * (b - a);
}

/** Potencias de 10 (y sus mitades: 1, 2, 5…) que caen dentro de [min, max], para las marcas de un eje logarítmico. */
export function marcasLog(min: number, max: number): number[] {
  const marcas: number[] = [];
  for (let e = Math.floor(Math.log10(min)); e <= Math.ceil(Math.log10(max)); e++) {
    for (const m of [1, 2, 5]) {
      const v = m * 10 ** e;
      if (v >= min * 0.999 && v <= max * 1.001) marcas.push(Number(v.toPrecision(3)));
    }
  }
  return marcas;
}

/**
 * Límites del eje: un valor redondo (1, 2 o 5 por potencia de 10) por debajo del mínimo y otro por encima del máximo,
 * con un poco de margen (×0,8 y ×1,25) para que ningún punto quede pegado al borde.
 */
export function rangoLog(valores: readonly number[]): [number, number] {
  const positivos = valores.filter((v) => v > 0);
  if (!positivos.length) return [0.1, 10];
  const lo = Math.min(...positivos);
  const hi = Math.max(...positivos);
  const abajo = (v: number) => {
    const p = 10 ** Math.floor(Math.log10(v));
    return v / p >= 5 ? 5 * p : v / p >= 2 ? 2 * p : p;
  };
  const arriba = (v: number) => {
    const p = 10 ** Math.floor(Math.log10(v));
    return v / p <= 1 ? p : v / p <= 2 ? 2 * p : v / p <= 5 ? 5 * p : 10 * p;
  };
  const a = abajo(lo * 0.8);
  const b = arriba(hi * 1.25);
  return a === b ? [a / 2, b * 2] : [a, b];
}

export const NOMBRE_CUADRANTE: Record<Cuadrante, string> = {
  'agudo-cronico': 'Agudas y crónicas',
  agudo: 'Agudas (largas)',
  cronico: 'Crónicas (frecuentes)',
  controlado: 'Bajo control',
};
