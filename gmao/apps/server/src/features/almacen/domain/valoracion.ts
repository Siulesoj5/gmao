import { fail } from '../../../shared/errors.ts';

/**
 * Reglas del almacén de repuestos, sin base de datos.
 *
 * Valoración por precio medio ponderado (PMP): el Plan General de Contabilidad (Real Decreto 1514/2007, norma de
 * registro y valoración 10.ª «Existencias», apartado 1.3) admite, para bienes intercambiables, el método del precio o
 * coste medio ponderado. Con cada entrada:
 *
 *   PMP nuevo = (Q₀ · P₀ + q · p) / (Q₀ + q)
 *
 * donde Q₀ y P₀ son las existencias y el precio medio antes de la entrada, y q y p la cantidad y el precio de lo que
 * entra. Las salidas no cambian el precio medio: salen a ese precio.
 */
export function precioMedio(existencias: number, precioActual: number, cantidad: number, precio: number): number {
  if (cantidad <= 0) fail(400, 'La cantidad que entra tiene que ser mayor que cero');
  // Si no había nada (o había un descuadre en negativo), el precio es el de la entrada.
  if (existencias <= 0) return redondear(precio, 4);
  return redondear((existencias * precioActual + cantidad * precio) / (existencias + cantidad), 4);
}

/**
 * El precio medio al quitar una entrada mal apuntada: la misma fórmula despejada, P₀ = (Q · P − q · p) / (Q − q). Si no
 * queda nada, o ya se gastó tanto que no sale un precio con sentido, se deja el que hay.
 */
export function precioSinEntrada(existencias: number, precioActual: number, cantidad: number, precio: number): number {
  const quedan = existencias - cantidad;
  const p = quedan > 0 ? (existencias * precioActual - cantidad * precio) / quedan : precioActual;
  return p >= 0 ? redondear(p, 4) : precioActual;
}

/**
 * Punto de pedido clásico de la gestión de inventarios con revisión continua (Silver, Pyke y Thomas, «Inventory and
 * Production Management in Supply Chains», 4.ª ed., CRC Press, 2017, cap. 6):
 *
 *   s = d · L + SS
 *
 * con d el consumo medio diario, L el plazo de entrega en días y SS el stock de seguridad (aquí, el stock mínimo).
 * Se ofrece como sugerencia junto al punto de pedido que haya puesto el responsable.
 */
export function puntoDePedido(consumoDiario: number, plazoDias: number, stockSeguridad: number): number {
  return redondear(consumoDiario * plazoDias + stockSeguridad, 2);
}

export interface NivelStock {
  existencias: number;
  stock_minimo: number;
  stock_maximo: number | null;
  punto_pedido: number | null;
}

/** El punto de pedido que vale: el que se haya puesto o, si no, el stock mínimo. */
export const puntoEfectivo = (r: NivelStock): number => r.punto_pedido ?? r.stock_minimo;

/** Hay que pedir cuando las existencias bajan hasta el punto de pedido (y ese punto es mayor que cero). */
export const hayQuePedir = (r: NivelStock): boolean => puntoEfectivo(r) > 0 && r.existencias <= puntoEfectivo(r);

/**
 * Cuánto pedir con el sistema de mínimo y máximo (s, S): se pide hasta llegar al máximo S. Sin máximo, hasta el punto
 * de pedido más una unidad, para salir de la zona de pedido. Cero si no hay que pedir.
 */
export function cantidadAPedir(r: NivelStock): number {
  if (!hayQuePedir(r)) return 0;
  const hasta = r.stock_maximo ?? puntoEfectivo(r) + 1;
  return Math.max(1, Math.ceil(hasta - r.existencias));
}

/** Consumo medio diario: lo que ha salido (sin contar devoluciones) en los últimos `dias` días, entre esos días. */
export const consumoDiario = (salidas: number, dias = 365): number => (dias > 0 ? Math.max(0, salidas) / dias : 0);

const redondear = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d;
