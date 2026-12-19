/**
 * Cuentas del informe mensual a partir de las órdenes con vida en el mes. Van aparte de la página para poder
 * probarlas con valores hechos a mano.
 */

export interface OrdenMes {
  tipo: 'correctiva' | 'preventiva' | 'mejora';
  estado: string;
  creada: string;
  fin: string | null;
}

export interface PorTipo {
  correctiva: number;
  preventiva: number;
  mejora: number;
  total: number;
}

export interface CuentasMes {
  /** Avisos y órdenes que se abrieron en el mes. */
  recibidas: PorTipo;
  /** Las que se terminaron en el mes (aunque se abrieran antes). */
  terminadas: PorTipo;
  /** Las que seguían sin terminar el último día del mes: la cartera pendiente. */
  pendientes: PorTipo;
  /** Preventivas abiertas en el mes y ya terminadas, sobre las preventivas abiertas en el mes (de 0 a 100). */
  cumplimientoPreventivo: number | null;
}

const vacio = (): PorTipo => ({ correctiva: 0, preventiva: 0, mejora: 0, total: 0 });
const sumar = (t: PorTipo, tipo: OrdenMes['tipo']) => {
  t[tipo]++;
  t.total++;
};
const dia = (sello: string) => sello.slice(0, 10);

/** Primer y último día (AAAA-MM-DD) de un mes AAAA-MM. */
export function limitesMes(mes: string): { desde: string; hasta: string } {
  const [a, m] = mes.split('-').map(Number) as [number, number];
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return { desde: `${mes}-01`, hasta: `${mes}-${String(ultimo).padStart(2, '0')}` };
}

/** El mes anterior a uno dado, AAAA-MM. */
export function mesAnterior(mes: string): string {
  const [a, m] = mes.split('-').map(Number) as [number, number];
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`;
}

export function cuentasMes(ordenes: OrdenMes[], mes: string): CuentasMes {
  const { desde, hasta } = limitesMes(mes);
  const recibidas = vacio();
  const terminadas = vacio();
  const pendientes = vacio();
  let preventivas = 0;
  let preventivasHechas = 0;
  for (const o of ordenes) {
    if (o.estado === 'cancelada') continue;
    const creada = dia(o.creada);
    const fin = o.fin ? dia(o.fin) : null;
    if (creada > hasta) continue;
    if (creada >= desde) {
      sumar(recibidas, o.tipo);
      if (o.tipo === 'preventiva') {
        preventivas++;
        if (fin && fin <= hasta) preventivasHechas++;
      }
    }
    if (fin && fin >= desde && fin <= hasta) sumar(terminadas, o.tipo);
    if (!fin || fin > hasta) sumar(pendientes, o.tipo);
  }
  return {
    recibidas,
    terminadas,
    pendientes,
    cumplimientoPreventivo: preventivas ? (preventivasHechas / preventivas) * 100 : null,
  };
}

/** Variación de un indicador respecto al mes anterior, como texto con signo; «—» si no se puede comparar. */
export function variacion(actual: number | null, anterior: number | null, decimales = 1): string {
  if (actual === null || anterior === null) return '—';
  const d = actual - anterior;
  const t = Math.abs(d).toLocaleString('es-ES', { maximumFractionDigits: decimales });
  return d === 0 ? '=' : `${d > 0 ? '+' : '−'}${t}`;
}
