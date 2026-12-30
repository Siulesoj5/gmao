/**
 * Si un aparato mide bien, punto a punto. La regla de decisión sale de JCGM 106:2012 (apartado 8) e ILAC-G8:09/2019:
 *
 * - `simple`: vale si el error no pasa del máximo permitido (ILAC-G8, 4.2.1). No tiene en cuenta la incertidumbre.
 * - `guarda`: vale si no pasa ni sumándole la incertidumbre expandida U, y no vale si pasa hasta restándosela
 *   (banda de guarda w = U, ILAC-G8, 4.2.2 y 4.2.3). En medio no se puede decidir.
 */

export type Regla = 'simple' | 'guarda';
export type Resultado = 'conforme' | 'no_conforme' | 'indeterminado';
export interface PuntoMedido {
  referencia: number;
  indicacion: number;
  incertidumbre: number | null;
}

/** Sin los restos de los decimales binarios: 10,02 − 10 tiene que dar 0,02. */
const limpio = (n: number) => Number(n.toPrecision(9));

/** Error de indicación (VIM 2012, 5.16 y 2.16): lo que marca menos lo que tenía que marcar. */
export const errorDe = (p: PuntoMedido): number => limpio(p.indicacion - p.referencia);

export function decidirPunto(p: PuntoMedido, maximo: number, regla: Regla): Resultado {
  const e = Math.abs(errorDe(p));
  if (regla === 'simple') return e <= maximo ? 'conforme' : 'no_conforme';
  if (p.incertidumbre === null) return 'indeterminado';
  if (limpio(e + p.incertidumbre) <= maximo) return 'conforme';
  return limpio(e - p.incertidumbre) > maximo ? 'no_conforme' : 'indeterminado';
}

/** El peor de los puntos manda. */
export function decidir(puntos: readonly PuntoMedido[], maximo: number, regla: Regla): Resultado | null {
  if (!puntos.length) return null;
  const r = puntos.map((p) => decidirPunto(p, maximo, regla));
  return r.includes('no_conforme') ? 'no_conforme' : r.includes('indeterminado') ? 'indeterminado' : 'conforme';
}
