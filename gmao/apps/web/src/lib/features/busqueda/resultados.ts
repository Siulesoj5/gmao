import type { Esquema } from '#lib/api/client.ts';
import { ESTADOS_ACTIVO } from '../activos/etiquetas.ts';
import { ESTADOS_AUDITORIA } from '../calidad/auditorias.ts';
import { ESTADOS_CONTROL } from '../calidad/controles.ts';
import { ESTADOS as ESTADOS_NC } from '../calidad/vista.ts';
import type { NombreIcono } from '../marco/iconos.ts';
import { ESTADOS as ESTADOS_ORDEN, tonoEstado, type Estado } from '../ordenes/etiquetas.ts';
import { ESTADOS_PEDIDO, tonoPedido } from '../proveedores/etiquetas.ts';
import { ESTADOS as ESTADOS_SUGERENCIA } from '../sugerencias/etiquetas.ts';

/** Cómo se enseña lo que encuentra el servidor: nombre e icono de cada tipo, su estado y a dónde lleva. */

export type Resultado = Esquema<'ResultadoBusqueda'>;
export type Tipo = Esquema<'TipoResultado'>;

export const TIPOS: Record<Tipo, { nombre: string; icono: NombreIcono }> = {
  maquina: { nombre: 'Máquinas', icono: 'activos' },
  orden: { nombre: 'Órdenes', icono: 'ordenes' },
  repuesto: { nombre: 'Repuestos', icono: 'repuestos' },
  pedido: { nombre: 'Pedidos', icono: 'shopping-cart' },
  proveedor: { nombre: 'Proveedores', icono: 'externos' },
  plan: { nombre: 'Planes', icono: 'planes' },
  gama: { nombre: 'Gamas', icono: 'procedimientos' },
  punto: { nombre: 'Puntos de medida', icono: 'activity' },
  ronda: { nombre: 'Rondas', icono: 'route' },
  persona: { nombre: 'Personas', icono: 'user' },
  analisis: { nombre: 'Causa raíz', icono: 'calidad' },
  no_conformidad: { nombre: 'No conformidades', icono: 'calidad' },
  auditoria: { nombre: 'Auditorías', icono: 'calidad' },
  control: { nombre: 'Controles', icono: 'calidad' },
  sugerencia: { nombre: 'Sugerencias', icono: 'lightbulb' },
  documentacion: { nombre: 'Documentos', icono: 'file-text' },
  documento: { nombre: 'Archivos sueltos', icono: 'file-text' },
};

export const RECOMENDACIONES = {
  mis_ordenes: 'Tus órdenes abiertas',
  urgentes: 'Órdenes urgentes',
  paradas: 'Máquinas paradas',
} as const;

const de = <T extends string>(nombres: Record<T, string>, estado: string): string =>
  estado in nombres ? nombres[estado as T] : estado;

const DE_CALIDAD: Partial<Record<Tipo, Record<string, { nombre: string; tono: string }>>> = {
  no_conformidad: ESTADOS_NC,
  auditoria: ESTADOS_AUDITORIA,
  control: ESTADOS_CONTROL,
};

/** La pastilla del estado, o null si es lo normal (una máquina en servicio, un repuesto en uso). */
export function pastilla(r: Pick<Resultado, 'tipo' | 'estado'>): { texto: string; tono: string } | null {
  const { tipo, estado } = r;
  if (!estado || (tipo === 'maquina' && estado === 'servicio')) return null;
  if (estado === 'baja') return { texto: tipo === 'plan' || tipo === 'ronda' ? 'Sin usar' : 'De baja', tono: 'gris' };
  if (tipo === 'orden') return { texto: de(ESTADOS_ORDEN, estado), tono: tonoEstado(estado as Estado) };
  if (tipo === 'maquina') return { texto: de(ESTADOS_ACTIVO, estado), tono: 'alerta' };
  if (tipo === 'pedido')
    return { texto: de(ESTADOS_PEDIDO, estado), tono: tonoPedido(estado as keyof typeof ESTADOS_PEDIDO) };
  if (tipo === 'sugerencia') return { texto: de(ESTADOS_SUGERENCIA, estado), tono: 'gris' };
  const deCalidad = DE_CALIDAD[tipo]?.[estado];
  if (deCalidad) return { texto: deCalidad.nombre, tono: deCalidad.tono };
  if (tipo === 'analisis') return { texto: estado === 'abierto' ? 'Abierto' : 'Cerrado', tono: 'gris' };
  return { texto: estado, tono: 'gris' };
}

/** El código tal como se lee: las órdenes y los pedidos, con su número. */
export const codigoVisible = (r: Pick<Resultado, 'tipo' | 'codigo'>): string =>
  r.codigo && (r.tipo === 'orden' || r.tipo === 'pedido') ? `n.º ${r.codigo}` : r.codigo;

/** Lo que no tiene ficha propia se abre en su lista, ya buscado. */
const SIN_FICHA: readonly Tipo[] = ['plan', 'persona', 'sugerencia'];

/** A dónde lleva, sin la base de la aplicación. */
export function enlaceDe(r: Pick<Resultado, 'tipo' | 'enlace' | 'titulo'>): string {
  if (!SIN_FICHA.includes(r.tipo)) return r.enlace;
  return `${r.enlace}${r.enlace.includes('?') ? '&' : '?'}buscar=${encodeURIComponent(r.titulo.trim())}`;
}
