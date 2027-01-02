import type { Respuesta } from '#lib/api/client.ts';

export type Datos = Respuesta<'/api/almacen/protegido'>;
export type Articulo = Datos['articulos'][number];
export type Autorizacion = Datos['autorizaciones'][number];

const r4 = (n: number) => Math.round(n * 10_000) / 10_000;
export const quedaDe = (a: Autorizacion): number => r4(Math.max(0, a.cantidad - a.usado));

/** Cómo está un permiso hoy. */
export function estadoDe(a: Autorizacion, hoy: string): { texto: string; tono: 'bien' | 'aviso' | 'gris' | 'alerta' } {
  if (a.estado === 'pedida') return { texto: 'Por decidir', tono: 'aviso' };
  if (a.estado === 'rechazada') return { texto: 'No aceptado', tono: 'alerta' };
  if (a.estado === 'retirada') return { texto: 'Retirado', tono: 'gris' };
  if (quedaDe(a) === 0) return { texto: 'Usado entero', tono: 'gris' };
  if (a.hasta < hoy) return { texto: 'Acabado', tono: 'gris' };
  return { texto: 'Vale', tono: 'bien' };
}

/** Cuánto hay que pedir para sacar esa cantidad: lo que no cubre lo que está libre, sin pasar de lo protegido. */
export const haceFalta = (x: Pick<Articulo, 'libre' | 'protegida'>, sacar: number): number =>
  r4(Math.min(x.protegida, Math.max(0, sacar - x.libre)));
