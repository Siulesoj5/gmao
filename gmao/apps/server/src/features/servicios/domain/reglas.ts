/** Ofertas y reclamaciones a proveedores. Sin base de datos. */

export const PIDE = ['reparacion', 'sustitucion', 'abono'] as const;
export const ESTADOS_RECLAMACION = ['enviada', 'aceptada', 'parcial', 'rechazada', 'resuelta', 'retirada'] as const;
export type EstadoReclamacion = (typeof ESTADOS_RECLAMACION)[number];

/** Una rechazada no se reabre: si hay algo nuevo que decir, se hace otra. */
export const PASOS_RECLAMACION: Record<EstadoReclamacion, readonly EstadoReclamacion[]> = {
  enviada: ['aceptada', 'parcial', 'rechazada', 'retirada'],
  aceptada: ['resuelta', 'retirada'],
  parcial: ['resuelta', 'retirada'],
  rechazada: [],
  resuelta: [],
  retirada: [],
};

/** Días sin respuesta a partir de los que se avisa. */
export const DIAS_SIN_RESPUESTA = 15;

export interface OfertaRecibida {
  id: number;
  importe: number;
  excluye: string;
}

/**
 * Elegir pide explicarlo cuando no se ve por qué: si solo hay una, si hay otra más barata o si deja algo fuera, porque
 * entonces el precio no se puede comparar sin más.
 */
export const pideMotivoOferta = (elegida: OfertaRecibida, recibidas: readonly OfertaRecibida[]): boolean =>
  recibidas.length < 2 || elegida.excluye !== '' || recibidas.some((o) => o.importe < elegida.importe);
