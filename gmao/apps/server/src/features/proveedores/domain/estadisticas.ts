/**
 * Estadísticas de un proveedor a partir de sus pedidos y de sus trabajos en las órdenes. Sirven para evaluarlo y
 * decidir si se le sigue comprando: la ISO 9001:2015 (apartado 8.4.1) pide criterios de evaluación y seguimiento del
 * desempeño de los proveedores externos, y estos son los habituales (plazo real, entregas a tiempo e incidencias).
 */

export interface PedidoParaEstadistica {
  estado: string;
  /** AAAA-MM-DD */
  fecha_pedido: string | null;
  fecha_prevista: string | null;
  fecha_recepcion: string | null;
  importe: number;
  incidencia: string;
}

export interface EstadisticasPedidos {
  /** Pedidos enviados (sin borradores ni cancelados). */
  pedidos: number;
  /** Importe de esos pedidos, en euros. */
  importe: number;
  /** Pedidos recibidos del todo. */
  recibidos: number;
  /** Media de días entre el pedido y la recepción. */
  plazo_medio_dias: number | null;
  /** Porcentaje de pedidos recibidos (con fecha prevista) que llegaron en esa fecha o antes. */
  a_tiempo_pct: number | null;
  /** Porcentaje de pedidos recibidos con alguna incidencia (material mal, roto, incompleto…). */
  incidencias_pct: number | null;
}

const DIA = 86_400_000;
/** Días entre dos fechas AAAA-MM-DD (en UTC, para que no cuente el cambio de hora). */
export const diasEntre = (desde: string, hasta: string): number =>
  Math.round((Date.parse(`${hasta.slice(0, 10)}T00:00:00Z`) - Date.parse(`${desde.slice(0, 10)}T00:00:00Z`)) / DIA);

const redondear = (x: number, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
const pct = (n: number, de: number) => (de ? redondear((100 * n) / de) : null);

export function estadisticasPedidos(pedidos: readonly PedidoParaEstadistica[]): EstadisticasPedidos {
  const enviados = pedidos.filter((p) => p.estado !== 'borrador' && p.estado !== 'cancelado');
  const recibidos = enviados.filter((p) => p.estado === 'recibido' && p.fecha_recepcion);
  const conPlazo = recibidos.filter((p) => p.fecha_pedido);
  const conPrevista = recibidos.filter((p) => p.fecha_prevista);
  return {
    pedidos: enviados.length,
    importe: redondear(
      enviados.reduce((s, p) => s + p.importe, 0),
      2,
    ),
    recibidos: recibidos.length,
    plazo_medio_dias: conPlazo.length
      ? redondear(conPlazo.reduce((s, p) => s + diasEntre(p.fecha_pedido!, p.fecha_recepcion!), 0) / conPlazo.length)
      : null,
    a_tiempo_pct: pct(
      conPrevista.filter((p) => p.fecha_recepcion!.slice(0, 10) <= p.fecha_prevista!.slice(0, 10)).length,
      conPrevista.length,
    ),
    incidencias_pct: pct(recibidos.filter((p) => p.incidencia.trim()).length, recibidos.length),
  };
}
