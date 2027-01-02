import type { Respuesta } from '#lib/api/client.ts';
import { fecha, numero } from '#lib/ui/formato.ts';

export type Datos = Respuesta<'/api/almacen/ajeno'>;
export type Permiso = Datos['permisos'][number];
export type Articulo = Datos['almacenes'][number]['articulos'][number];

export const CAUSAS: Record<Datos['cambios'][number]['causa'], string> = {
  compra: 'Lo compramos',
  venta: 'Lo vendemos',
  cesion: 'Cesión sin cobrar',
  fin_contrato: 'Acaba el contrato',
  otra: 'Otra cosa',
};

/** Cómo está un permiso hoy. */
export function estadoPermiso(p: Permiso, hoy: string): { texto: string; tono: 'bien' | 'aviso' | 'gris' } {
  if (p.retirado) return { texto: 'Retirado', tono: 'gris' };
  if (p.hasta !== null && p.hasta < hoy) return { texto: 'Acabado', tono: 'gris' };
  if (p.desde > hoy) return { texto: `Desde el ${fecha(p.desde)}`, tono: 'aviso' };
  if (p.cantidad !== null && p.usado >= p.cantidad) return { texto: 'Gastado entero', tono: 'gris' };
  return { texto: 'Vale', tono: 'bien' };
}

/** Lo que se puede gastar de un artículo, en una frase. */
export const loQueDeja = (a: Articulo): string =>
  a.permiso === 'no_hace_falta'
    ? 'Se puede gastar'
    : a.permiso === 'falta'
      ? 'Sin permiso'
      : a.dejan === null
        ? 'Con permiso, sin tope'
        : a.dejan > 0
          ? `Se pueden gastar ${numero(a.dejan)}`
          : 'Permiso gastado';

/** Cada línea se redondea al céntimo y luego se suma, igual que al guardarlo. */
export const totalDe = (lineas: readonly { cantidad: number; precio: number }[]): number =>
  Math.round(lineas.reduce((s, l) => s + Math.round(l.cantidad * l.precio * 100) / 100, 0) * 100) / 100;
