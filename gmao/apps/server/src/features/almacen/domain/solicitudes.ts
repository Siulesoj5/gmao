/** Reglas de las solicitudes de compra, sin base de datos. */

export type EstadoSolicitud = 'pendiente' | 'aprobada' | 'rechazada' | 'cancelada';
export type Situacion = EstadoSolicitud | 'pedida' | 'recibida';

const redondear = (x: number, d = 4) => Math.round(x * 10 ** d) / 10 ** d;

export const importeDe = (lineas: readonly { cantidad: number; precio: number }[]): number =>
  redondear(
    lineas.reduce((s, l) => s + l.cantidad * l.precio, 0),
    2,
  );

/**
 * Quién la puede decidir: por debajo del umbral, quien lleva el almacén; desde ahí, quien aprueba las compras. Quien
 * aprueba las compras decide siempre. Lo que pide uno mismo solo lo decide si aprueba las compras.
 */
export function puedeDecidir(
  s: { importe: number; propia: boolean },
  umbral: number,
  tiene: (permiso: 'almacen.gestionar' | 'compras.aprobar') => boolean,
): boolean {
  if (tiene('compras.aprobar')) return true;
  return tiene('almacen.gestionar') && s.importe < umbral && !s.propia;
}

/** A quién se avisa de que hay una solicitud por decidir. */
export const permisoParaDecidir = (importe: number, umbral: number): 'almacen.gestionar' | 'compras.aprobar' =>
  importe < umbral ? 'almacen.gestionar' : 'compras.aprobar';

/** Lo aprobado que todavía no está en ningún pedido. */
export const porPedir = (l: { aprobada: number | null; pedida: number }): number =>
  Math.max(0, redondear((l.aprobada ?? 0) - l.pedida));

/** Cómo va: una solicitud aprobada pasa a pedida cuando no falta nada por pedir y a recibida cuando ha llegado todo. */
export function situacion(s: {
  estado: EstadoSolicitud;
  aprobada: number;
  pedida: number;
  recibida: number;
}): Situacion {
  if (s.estado !== 'aprobada' || s.pedida < s.aprobada - 0.0001) return s.estado;
  return s.recibida < s.aprobada - 0.0001 ? 'pedida' : 'recibida';
}
