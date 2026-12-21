import type { NombreIcono } from '#lib/features/marco/iconos.ts';

/**
 * Cómo se agrupan y se pintan los proveedores y los trabajos que hacen en las órdenes. Las cifras de cada proveedor
 * (plazo real, entregas a tiempo, incidencias) las calcula el servidor (proveedores/domain/estadisticas.ts); aquí solo
 * se decide el color y el grupo.
 */

export const ICONO_TIPO: Record<string, NombreIcono> = {
  servicio_tecnico: 'wrench',
  subcontrata: 'briefcase',
  repuestos: 'package',
  fabricante: 'factory',
  otros: 'boxes',
};

/** En el orden en que se listan: primero los que vienen al taller. */
export const ORDEN_TIPOS = ['servicio_tecnico', 'subcontrata', 'repuestos', 'fabricante', 'otros'] as const;

export const TIPOS_PLURAL: Record<(typeof ORDEN_TIPOS)[number], string> = {
  servicio_tecnico: 'Servicio técnico',
  subcontrata: 'Subcontratas',
  repuestos: 'Repuestos',
  fabricante: 'Fabricantes',
  otros: 'Otros',
};

/**
 * Por debajo del 80 % de entregas a tiempo el proveedor se marca para revisarlo; del 80 al 90 %, en ámbar. Es el
 * umbral que usa la ficha de proveedor para su evaluación (ISO 9001:2015, 8.4.1, pide fijar criterios, no cuáles).
 */
export const UMBRAL_A_TIEMPO = 80;

export function tonoATiempo(pct: number | null): 'bien' | 'aviso' | 'alerta' | '' {
  if (pct === null) return '';
  if (pct < UMBRAL_A_TIEMPO) return 'alerta';
  return pct < 90 ? 'aviso' : 'bien';
}

/** Con más del 10 % de pedidos con incidencias, en rojo. */
export const muchasIncidencias = (pct: number | null): boolean => (pct ?? 0) > 10;

export const GRUPOS_TRABAJO = [
  { clave: 'pedido', nombre: 'Pedidos', tono: 'gris' },
  { clave: 'en_curso', nombre: 'En curso', tono: 'aviso' },
  { clave: 'terminado', nombre: 'Terminados este mes', tono: 'bien' },
] as const;
export type GrupoTrabajo = (typeof GRUPOS_TRABAJO)[number]['clave'];

/**
 * El grupo de un trabajo externo por el estado de su orden: pedido (aún sin empezar), en curso (empezado o esperando)
 * o terminado este mes. Los terminados antes y los cancelados no se ven: null.
 */
export function grupoTrabajo(o: { estado: string; fin: string | null }, inicioMes: string): GrupoTrabajo | null {
  if (o.estado === 'cancelada') return null;
  if (o.estado === 'terminada' || o.estado === 'cerrada') {
    return o.fin && o.fin.slice(0, 10) >= inicioMes ? 'terminado' : null;
  }
  return o.estado === 'en_curso' || o.estado === 'en_espera' ? 'en_curso' : 'pedido';
}

/** Las máquinas en las que ha trabajado un proveedor, con cuántos trabajos, de más a menos. */
export function maquinasAtendidas(
  ordenes: readonly { activo_id: number; activo_codigo: string; activo_nombre: string }[],
): { activo_id: number; codigo: string; nombre: string; trabajos: number }[] {
  const lista: { activo_id: number; codigo: string; nombre: string; trabajos: number }[] = [];
  for (const o of ordenes) {
    const m = lista.find((x) => x.activo_id === o.activo_id);
    if (m) m.trabajos++;
    else lista.push({ activo_id: o.activo_id, codigo: o.activo_codigo, nombre: o.activo_nombre, trabajos: 1 });
  }
  return lista.sort((a, b) => b.trabajos - a.trabajos || a.codigo.localeCompare(b.codigo));
}
