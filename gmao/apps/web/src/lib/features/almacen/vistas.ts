import type { NombreIcono } from '#lib/features/marco/iconos.ts';
import { fechaLocal, numero, sumarDias } from '#lib/ui/formato.ts';

/**
 * Cómo se agrupan y se pintan los repuestos, los pedidos y los movimientos del almacén. Sin cálculo de reposición:
 * si hay que pedir y cuánto lo dice el servidor (punto de pedido y stock máximo, en domain/stock-critico.ts).
 */

export const GRUPOS_EXISTENCIAS = [
  { clave: 'pedir', nombre: 'Hay que pedir', tono: 'alerta' },
  { clave: 'camino', nombre: 'Pedido en camino', tono: '' },
  { clave: 'ok', nombre: 'Con existencias', tono: 'bien' },
  { clave: 'baja', nombre: 'Dados de baja', tono: 'gris' },
] as const;
export type GrupoExistencias = (typeof GRUPOS_EXISTENCIAS)[number]['clave'];

interface RepuestoParaGrupo {
  activo: boolean | number;
  a_pedir: boolean;
  en_camino?: number;
}

/** Si ya hay algo pedido que no ha llegado, va a «en camino» aunque aún esté por debajo del punto de pedido. */
export function grupoExistencias(r: RepuestoParaGrupo): GrupoExistencias {
  if (!r.activo) return 'baja';
  if ((r.en_camino ?? 0) > 0) return 'camino';
  return r.a_pedir ? 'pedir' : 'ok';
}

export function porExistencias<T extends RepuestoParaGrupo>(lista: readonly T[]) {
  return GRUPOS_EXISTENCIAS.map((g) => ({ ...g, elementos: lista.filter((r) => grupoExistencias(r) === g.clave) }));
}

/**
 * La barra de existencias: cuánto se llena y dónde va la marca del punto de pedido, de 0 a 1. La escala llega al stock
 * máximo; si no lo tiene, al doble del punto de pedido; y nunca se queda corta para las existencias de hoy.
 */
export function barraExistencias(r: { existencias: number; punto_efectivo: number; stock_maximo: number | null }) {
  const tope = Math.max(r.stock_maximo ?? 0, r.punto_efectivo * 2, r.existencias, 1);
  return { lleno: Math.max(0, r.existencias) / tope, marca: r.punto_efectivo / tope };
}

export const ESTADOS_KANBAN_PEDIDO = ['borrador', 'pedido', 'parcial', 'recibido'] as const;

/** Un pedido llega tarde si se envió, no ha llegado entero y ya pasó la fecha prevista. */
export const conRetraso = (p: { estado: string; fecha_prevista: string | null }, hoy: string): boolean =>
  (p.estado === 'pedido' || p.estado === 'parcial') && !!p.fecha_prevista && p.fecha_prevista < hoy;

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DIAS_SEMANA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

/** «23 dic» para una fecha AAAA-MM-DD. */
export function diaMes(f: string): string {
  const [, m, d] = f.slice(0, 10).split('-');
  return `${Number(d)} ${MESES[Number(m) - 1] ?? ''}`;
}

/** Un sello del servidor (en UTC) como fecha y hora de la persona. */
export function local(sello: string): { dia: string; hora: string } {
  const d = new Date(`${sello.replace(' ', 'T')}Z`);
  return { dia: fechaLocal(d), hora: `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}` };
}

/** «Hoy», «Ayer», el día de la semana si es de los últimos siete y la fecha si es anterior. */
export function nombreDia(dia: string, hoy: string): string {
  if (dia === hoy) return 'Hoy';
  if (dia === sumarDias(hoy, -1)) return 'Ayer';
  const d = new Date(`${dia}T12:00:00Z`);
  const semana = DIAS_SEMANA[d.getUTCDay()] ?? '';
  return dia >= sumarDias(hoy, -6) ? `${semana} ${d.getUTCDate()}` : `${semana} ${diaMes(dia)}`;
}

/** Los movimientos agrupados por el día (de la persona) en que se hicieron, del más reciente al más antiguo. */
export function porDia<T extends { creado: string }>(lista: readonly T[], hoy: string) {
  const grupos: { dia: string; nombre: string; elementos: (T & { hora: string })[] }[] = [];
  for (const m of [...lista].sort((a, b) => b.creado.localeCompare(a.creado))) {
    const { dia, hora } = local(m.creado);
    let g = grupos.find((x) => x.dia === dia);
    if (!g) grupos.push((g = { dia, nombre: nombreDia(dia, hoy), elementos: [] }));
    g.elementos.push({ ...m, hora });
  }
  return grupos;
}

/** Cuántos días hay desde un sello (o una fecha) hasta hoy, contando los dos: al menos 2, para poder trazar una línea. */
export function diasDesde(sello: string, hoy: string): number {
  const desde = local(sello.length > 10 ? sello : `${sello} 12:00:00`).dia;
  const dias = Math.round((Date.parse(`${hoy}T12:00:00Z`) - Date.parse(`${desde}T12:00:00Z`)) / 86_400_000) + 1;
  return Math.max(2, dias);
}

/**
 * Las existencias al final de cada día hacia atrás, desde las de hoy, deshaciendo los movimientos: cada movimiento
 * guarda la cantidad con su signo (las salidas en negativo y los ajustes como la diferencia con lo que había), así que
 * lo que había antes de él es lo de después menos su cantidad. Da un punto por día, del más antiguo a hoy.
 */
export function historiaExistencias(
  actual: number,
  movimientos: readonly { creado: string; cantidad: number }[],
  hoy: string,
  dias: number,
): { dia: string; cantidad: number }[] {
  const porDiaMov = new Map<string, number>();
  for (const m of movimientos) {
    const { dia } = local(m.creado);
    porDiaMov.set(dia, (porDiaMov.get(dia) ?? 0) + m.cantidad);
  }
  const puntos: { dia: string; cantidad: number }[] = [];
  let cantidad = actual;
  for (let i = 0; i < dias; i++) {
    const dia = sumarDias(hoy, -i);
    puntos.push({ dia, cantidad: Math.round(cantidad * 1000) / 1000 });
    cantidad -= porDiaMov.get(dia) ?? 0;
  }
  return puntos.reverse();
}

/** Cada tipo de movimiento con su icono: lo que entra en verde, lo que sale en rojo y los recuentos en ámbar. */
export const TIPOS_MOV = {
  entrada: { nombre: 'Entrada', icono: 'arrow-down-left', tono: 'entra' },
  salida: { nombre: 'Salida', icono: 'arrow-up-right', tono: 'sale' },
  devolucion: { nombre: 'Devolución', icono: 'arrow-down-left', tono: 'entra' },
  devolucion_proveedor: { nombre: 'Devolución al proveedor', icono: 'arrow-up-right', tono: 'sale' },
  ajuste: { nombre: 'Ajuste de inventario', icono: 'scale', tono: 'ajuste' },
  prestamo: { nombre: 'Préstamo a una persona', icono: 'arrow-left-right', tono: 'ajuste' },
  traslado: { nombre: 'Traslado', icono: 'arrow-left-right', tono: 'ajuste' },
} as const satisfies Record<string, { nombre: string; icono: NombreIcono; tono: string }>;

/** Una cantidad con su signo delante: +60, −2 (con el signo menos de verdad, no el guion). */
export const conSigno = (n: number): string => `${n > 0 ? '+' : n < 0 ? '−' : ''}${numero(Math.abs(n))}`;

/** «Marta Ibáñez Soler» como «Marta I.», para que quepa en una columna estrecha. */
export function nombreCorto(nombre: string): string {
  const [n, a] = nombre.trim().split(/\s+/);
  return a ? `${n} ${a[0]}.` : nombre;
}

/**
 * Cuántas semanas duran las existencias al ritmo de consumo del último año (lo gastado en 12 meses entre 52). Sin
 * consumo no se agotan: null.
 */
export function semanasHastaAgotarse(existencias: number, consumo12Meses: number): number | null {
  if (consumo12Meses <= 0) return null;
  return Math.max(0, existencias) / (consumo12Meses / 52);
}
