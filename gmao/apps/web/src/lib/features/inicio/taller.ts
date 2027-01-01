/** Cuentas y listas del panel «Taller», a partir de las órdenes de la organización. */

export interface OrdenTaller {
  id: number;
  estado: string;
  prioridad: number;
  maquina_parada: boolean | number;
  fecha_programada: string | null;
  tipo: string;
  creada: string;
}

/** Los estados de una orden abierta, en el orden en que avanza, con su nombre en el panel y su color. */
export const TRAMOS_ABIERTAS = [
  { estado: 'aviso', nombre: 'Avisos', color: 'var(--warn)' },
  { estado: 'pendiente', nombre: 'Sin asignar', color: 'var(--muted)' },
  { estado: 'asignada', nombre: 'Asignadas', color: 'var(--accent)' },
  { estado: 'en_curso', nombre: 'En curso', color: 'var(--violeta)' },
  { estado: 'en_espera', nombre: 'En espera', color: 'var(--danger)' },
] as const;

const ABIERTA = new Set<string>(TRAMOS_ABIERTAS.map((t) => t.estado));
export const abierta = (o: { estado: string }) => ABIERTA.has(o.estado);

/** Cuántas órdenes abiertas hay en cada estado y qué parte de la barra le toca (en %, sumando 100). */
export function tramosAbiertas(ordenes: readonly { estado: string }[]) {
  const abiertas = ordenes.filter(abierta);
  return TRAMOS_ABIERTAS.map((t) => {
    const n = abiertas.filter((o) => o.estado === t.estado).length;
    return { ...t, n, ancho: abiertas.length ? (n / abiertas.length) * 100 : 0 };
  });
}

/** Días que lleva atrasada una orden programada antes de hoy (0 si no lo está). Fechas en AAAA-MM-DD. */
export function diasAtraso(fecha_programada: string | null, hoy: string): number {
  if (!fecha_programada || fecha_programada.slice(0, 10) >= hoy) return 0;
  return Math.round(
    (Date.parse(`${hoy}T00:00:00Z`) - Date.parse(`${fecha_programada.slice(0, 10)}T00:00:00Z`)) / 86_400_000,
  );
}

/**
 * Las órdenes abiertas que piden atención: las urgentes (prioridad 1), las que tienen la máquina parada y las
 * atrasadas (programadas antes de hoy, la misma regla que el servidor). Primero las de máquina parada, luego las
 * urgentes y luego las más atrasadas; a igualdad, la más antigua.
 */
export function urgentesYAtrasadas<O extends OrdenTaller>(ordenes: readonly O[], hoy: string): O[] {
  const peso = (o: O) => (o.maquina_parada ? 0 : o.prioridad === 1 ? 1 : 2);
  return ordenes
    .filter(
      (o) => abierta(o) && (o.prioridad === 1 || Boolean(o.maquina_parada) || diasAtraso(o.fecha_programada, hoy) > 0),
    )
    .sort(
      (a, b) =>
        peso(a) - peso(b) ||
        diasAtraso(b.fecha_programada, hoy) - diasAtraso(a.fecha_programada, hoy) ||
        a.creada.localeCompare(b.creada),
    );
}

/** Los pedidos que todavía tienen que llegar: primero el que antes se espera y, al final, los que no tienen fecha. */
export const pedidosQueFaltan = <P extends { estado: string; fecha_prevista: string | null }>(l: readonly P[]): P[] =>
  l
    .filter((p) => p.estado === 'pedido' || p.estado === 'parcial')
    .sort((a, b) => (a.fecha_prevista ?? '9').localeCompare(b.fecha_prevista ?? '9'));
