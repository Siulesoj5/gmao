import { ESTADOS, type Estado, type Orden } from './etiquetas.ts';

/** Los estados en el orden en que avanza una orden: así salen los grupos de la lista y las columnas del Kanban. */
export const ORDEN_ESTADOS: readonly Estado[] = [
  'aviso',
  'pendiente',
  'asignada',
  'en_curso',
  'en_espera',
  'terminada',
  'cerrada',
  'cancelada',
];
const ACABADOS: readonly Estado[] = ['terminada', 'cerrada', 'cancelada'];
export const acabada = (e: Estado) => ACABADOS.includes(e);

export type Criterio = 'urgencia' | 'prevista' | 'recientes';
export const CRITERIOS: Record<Criterio, string> = {
  urgencia: 'Más urgentes primero',
  prevista: 'Por fecha prevista',
  recientes: 'Más recientes primero',
};

type Fila = Pick<Orden, 'id' | 'estado' | 'prioridad' | 'creada' | 'fecha_programada'>;

/**
 * Ordena las órdenes de un grupo. Por urgencia: la prioridad y, a igual prioridad, la fecha prevista más cercana y
 * después la más antigua. Por fecha prevista: las que no tienen van al final. Siempre desempata el número.
 */
export function ordenar<T extends Fila>(lista: readonly T[], criterio: Criterio): T[] {
  const prevista = (o: T) => o.fecha_programada ?? '9999';
  const cmp: Record<Criterio, (a: T, b: T) => number> = {
    urgencia: (a, b) =>
      a.prioridad - b.prioridad || prevista(a).localeCompare(prevista(b)) || a.creada.localeCompare(b.creada),
    prevista: (a, b) => prevista(a).localeCompare(prevista(b)) || a.prioridad - b.prioridad,
    recientes: (a, b) => b.creada.localeCompare(a.creada),
  };
  return [...lista].sort((a, b) => cmp[criterio](a, b) || a.id - b.id);
}

/** Los grupos por estado que tienen alguna orden, en el orden en que avanza una orden. */
export function porEstado<T extends Fila>(lista: readonly T[], criterio: Criterio) {
  return ORDEN_ESTADOS.map((estado) => ({
    estado,
    nombre: ESTADOS[estado],
    ordenes: ordenar(
      lista.filter((o) => o.estado === estado),
      criterio,
    ),
  })).filter((g) => g.ordenes.length > 0);
}

/** Si la fecha prevista ya pasó y la orden sigue sin acabar. `hoy` en «AAAA-MM-DD». */
export const vencida = (o: Fila, hoy: string) =>
  !!o.fecha_programada && !acabada(o.estado) && o.fecha_programada.slice(0, 10) < hoy;

/** «18 dic» (o «18 dic 2025» si no es de este año), a partir de «AAAA-MM-DD…». */
export function diaCorto(s: string | null | undefined, hoy = new Date()): string {
  if (!s) return '—';
  const [a, m, d] = s.slice(0, 10).split('-').map(Number);
  if (!a || !m || !d) return s;
  const f = new Date(a, m - 1, d);
  const texto = f.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '');
  return a === hoy.getFullYear() ? texto : `${texto} ${a}`;
}

/** La fecha de hoy en «AAAA-MM-DD», en hora local. */
export const hoyTexto = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
