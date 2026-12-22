import { paginasPara } from '#lib/features/marco/menu.ts';
import type { Sesion } from '#lib/features/sesion/sesion.svelte.ts';
import type { ListaMaestra } from './listas.ts';

/** Lo que se elige en un desplegable y se puede dar de alta desde él. */
export type QueAlta =
  | { tipo: 'maestro'; lista: ListaMaestra }
  | { tipo: 'ubicacion' }
  /** `servicio`: hace trabajos (no solo vende). `homologado`: la lista solo admite homologados. */
  | { tipo: 'proveedor'; servicio?: boolean; homologado?: boolean }
  | { tipo: 'clase' }
  | { tipo: 'elemento'; clase_id: number | null }
  | { tipo: 'repuesto' };

/** La pantalla donde está la tabla de la que sale una lista. */
export interface TablaDeLista {
  ruta: '/maestros' | '/taxonomia' | '/proveedores' | '/almacen';
  /** Lo que va detrás de la ruta («?tabla=habilitaciones»). */
  busca: string;
  /** Cómo se llama, para «Abrir …». */
  nombre: string;
}

const EN_TAXONOMIA: readonly ListaMaestra[] = ['modos', 'mecanismos', 'causas', 'deteccion'];

/** Dónde está la tabla de la que sale una lista, si la persona puede entrar en esa pantalla. Si no, null. */
export function tablaDe(sesion: Pick<Sesion, 'puede' | 'yo'>, q: QueAlta): TablaDeLista | null {
  const [ruta, busca, nombre] =
    q.tipo === 'maestro'
      ? EN_TAXONOMIA.includes(q.lista)
        ? (['/taxonomia', `?parte=${q.lista}`, 'la codificación de averías'] as const)
        : (['/maestros', `?tabla=${q.lista}`, 'la tabla maestra'] as const)
      : q.tipo === 'ubicacion'
        ? (['/maestros', '?tabla=ubicaciones', 'las ubicaciones'] as const)
        : q.tipo === 'proveedor'
          ? (['/proveedores', '', 'los proveedores'] as const)
          : q.tipo === 'repuesto'
            ? (['/almacen', '', 'el almacén'] as const)
            : (['/taxonomia', '', 'la codificación de averías'] as const);
  // Las ubicaciones son de cada organización: quien solo cuida las tablas comunes no las ve en Maestros.
  if (q.tipo === 'ubicacion' && !sesion.puede('maestros.gestionar')) return null;
  const visibles = paginasPara(sesion.yo?.permisos ?? [], sesion.yo?.modulos);
  return visibles.some((p) => p.ruta === ruta) ? { ruta, busca, nombre } : null;
}
