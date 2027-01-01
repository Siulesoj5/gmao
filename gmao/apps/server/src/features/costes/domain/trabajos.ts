/**
 * Las cuentas del presupuesto de un trabajo. Cada porcentaje se aplica una sola vez y sobre una base que se dice:
 *
 * - Descuento: sobre la suma de las líneas.
 * - Gastos indirectos e imprevistos: los dos sobre la suma con el descuento hecho, no uno sobre otro.
 * - Coste: la suma con descuento, más indirectos e imprevistos. Es lo que se aprueba.
 * - Margen: sobre el coste. No forma parte del coste: da el precio para un cliente.
 * - Impuestos: sobre ese precio.
 */
export const CLASES_LINEA = ['mano_obra', 'material', 'servicio', 'equipo', 'otro', 'unidad', 'oferta'] as const;
export type ClaseLinea = (typeof CLASES_LINEA)[number];

export interface Porcentajes {
  descuento: number;
  indirectos: number;
  imprevistos: number;
  margen: number;
  impuesto: number;
}
export interface Totales {
  lineas: number;
  descuento: number;
  indirectos: number;
  imprevistos: number;
  coste: number;
  margen: number;
  precio: number;
  impuesto: number;
  total: number;
  /** Cuántas líneas no tienen precio: la suma se queda corta. */
  sin_precio: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export const importeLinea = (l: { cantidad: number; precio: number | null }): number | null =>
  l.precio === null ? null : r2(l.cantidad * l.precio);

export function totales(lineas: readonly { cantidad: number; precio: number | null }[], p: Porcentajes): Totales {
  const importes = lineas.map(importeLinea);
  const suma = r2(importes.reduce<number>((s, x) => s + (x ?? 0), 0));
  const parte = (base: number, tanto: number) => r2((base * tanto) / 100);
  const descuento = parte(suma, p.descuento);
  const base = r2(suma - descuento);
  const [indirectos, imprevistos] = [parte(base, p.indirectos), parte(base, p.imprevistos)];
  const coste = r2(base + indirectos + imprevistos);
  const margen = parte(coste, p.margen);
  const precio = r2(coste + margen);
  const impuesto = parte(precio, p.impuesto);
  return {
    ...{ lineas: suma, descuento, indirectos, imprevistos, coste, margen, precio, impuesto },
    ...{ total: r2(precio + impuesto), sin_precio: importes.filter((x) => x === null).length },
  };
}
