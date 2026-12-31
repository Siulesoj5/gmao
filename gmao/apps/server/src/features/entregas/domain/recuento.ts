import { fail } from '../../../shared/errors.ts';

/** Recuento de lo que tiene cada persona: qué falta por contar y qué no cuadra. */
export const RESOLUCIONES = ['perdido', 'desechado', 'correcta'] as const;
export type Resolucion = (typeof RESOLUCIONES)[number];

export interface Linea {
  esperada: number;
  contada: number | null;
  /** Lo que consta ahora que tiene. */
  quedan: number;
  resolucion: Resolucion | null;
}

/** Si lo ha devuelto después de empezar, no hay nada que contar. */
export const falta = (l: Pick<Linea, 'contada' | 'quedan'>): boolean => l.contada === null && l.quedan > 0;
export const noCuadra = (l: Pick<Linea, 'contada' | 'esperada' | 'resolucion'>): boolean =>
  l.contada !== null && l.contada !== l.esperada && l.resolucion === null;

export const resumen = (ls: readonly Linea[]) => ({
  total: ls.length,
  faltan: ls.filter(falta).length,
  no_cuadran: ls.filter(noCuadra).length,
});

/** Cuántos se dan por perdidos o tirados. Si se decide que la cuenta estaba mal, ninguno. */
export function cuantosMenos(l: Linea, que: Resolucion): number {
  if (!noCuadra(l)) fail(409, 'Ahí no hay nada que resolver');
  if (que === 'correcta') return 0;
  const n = Math.round((l.esperada - l.contada!) * 10_000) / 10_000;
  if (n <= 0) fail(400, 'Hay más de lo que consta: dáselo desde su ficha y explica aquí qué ha pasado');
  if (n > l.quedan) fail(409, 'Desde que se contó ha cambiado lo que tiene: cuéntalo otra vez');
  return n;
}

export function comprobarCierre(ls: readonly Linea[], justificacion: string): void {
  const r = resumen(ls);
  if (r.no_cuadran) fail(409, `Quedan ${r.no_cuadran} cosas que no cuadran por resolver`);
  if (r.faltan && !justificacion) fail(400, `Quedan ${r.faltan} cosas sin contar: explica por qué se cierra así`);
}
