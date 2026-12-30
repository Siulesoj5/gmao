/**
 * Stock crítico, stock de seguridad y tipos de artículo y de almacén. Reglas sin base de datos.
 *
 * Son dos cosas distintas y se guardan aparte:
 * - Stock de seguridad (`stock_minimo`): el colchón para no quedarse sin existencias mientras llega un pedido, por la
 *   variación del consumo y del plazo de entrega. Bajar de él es consumir el colchón: hay que pedir ya.
 * - Stock crítico (`stock_critico`): la cantidad que tiene que haber siempre porque sin ella se para una máquina
 *   crítica. Bajar de él es una alarma, aunque no se haya llegado al punto de pedido.
 */

/** Todo va en el mismo catálogo: repuestos, consumibles, herramientas e instrumentos de medida. */
export const CLASES_ARTICULO = ['repuesto', 'consumible', 'herramienta', 'instrumento', 'epi'] as const;
export type ClaseArticulo = (typeof CLASES_ARTICULO)[number];

/**
 * - propio: las existencias son de la organización.
 * - consigna: son del proveedor hasta que se sacan; se pagan al usarlas.
 * - terceros: son de otra empresa (por ejemplo, de un cliente); se guardan, pero no se valoran como propias.
 */
export const TIPOS_ALMACEN = ['propio', 'consigna', 'terceros'] as const;
export type TipoAlmacen = (typeof TIPOS_ALMACEN)[number];

export type Nivel = 'critico' | 'seguridad' | 'pedir' | 'ok';

/**
 * En qué nivel está un artículo según lo disponible (existencias menos lo reservado para órdenes):
 * por debajo del stock crítico → «critico»; por debajo del de seguridad → «seguridad»; en el punto de pedido o por
 * debajo → «pedir». Un límite a cero no cuenta. El punto de pedido, si no se ha puesto, es el stock de seguridad.
 */
export function nivelStock(r: {
  disponible: number;
  stock_critico: number;
  stock_minimo: number;
  punto_pedido: number | null;
}): Nivel {
  if (r.stock_critico > 0 && r.disponible < r.stock_critico) return 'critico';
  if (r.stock_minimo > 0 && r.disponible < r.stock_minimo) return 'seguridad';
  const punto = r.punto_pedido ?? r.stock_minimo;
  if (punto > 0 && r.disponible <= punto) return 'pedir';
  return 'ok';
}

/**
 * Desviación típica del consumo diario en un periodo de `dias` días, contando como cero los días sin salidas
 * (`salidasPorDia` solo trae los días con alguna). Es la desviación de la población:
 *
 *   media = Σx / N,   σ = √(Σx² / N − media²)
 */
export function desviacionDiaria(salidasPorDia: readonly number[], dias = 365): number {
  if (dias <= 0) return 0;
  const suma = salidasPorDia.reduce((s, x) => s + x, 0);
  const cuadrados = salidasPorDia.reduce((s, x) => s + x * x, 0);
  const media = suma / dias;
  return Math.sqrt(Math.max(0, cuadrados / dias - media * media));
}

/**
 * Valor de la normal tipificada para un nivel de servicio del 95 % (probabilidad de no quedarse sin existencias
 * durante el plazo de entrega): z = 1,645.
 */
export const Z_NIVEL_SERVICIO_95 = 1.645;

/**
 * Stock de seguridad sugerido con consumo diario variable y plazo de entrega fijo (Silver, Pyke y Thomas,
 * «Inventory and Production Management in Supply Chains», 4.ª ed., CRC Press, 2017, cap. 6):
 *
 *   SS = z · σd · √L
 *
 * con z el factor del nivel de servicio, σd la desviación típica del consumo diario y L el plazo en días. Supone
 * consumos de días distintos independientes entre sí. Se ofrece como sugerencia junto al que haya puesto el
 * responsable.
 */
export function stockSeguridadSugerido(z: number, desviacion: number, plazoDias: number): number {
  if (z <= 0 || desviacion <= 0 || plazoDias <= 0) return 0;
  return Math.round(z * desviacion * Math.sqrt(plazoDias) * 100) / 100;
}
