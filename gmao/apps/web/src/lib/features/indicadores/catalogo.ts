import type { Respuesta } from '#lib/api/client.ts';
import { numero } from '#lib/ui/formato.ts';

export type Indicador = Respuesta<'/api/indicadores/catalogo'>['lista'][number];

export const CUMPLE = {
  bien: { nombre: 'En su objetivo', tono: 'bien' },
  aviso: { nombre: 'Cerca del límite', tono: 'aviso' },
  mal: { nombre: 'Lejos de su objetivo', tono: 'alerta' },
} as const;

/** El valor con su unidad: «96,5 %», «12 h». */
export const cifra = (v: number, x: { unidad: string; decimales: number }): string =>
  `${numero(v, x.decimales)}${x.unidad ? ` ${x.unidad}` : ''}`;
