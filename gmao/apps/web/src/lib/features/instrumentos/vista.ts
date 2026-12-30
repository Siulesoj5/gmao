import type { Respuesta } from '#lib/api/client.ts';
import { numero } from '#lib/ui/formato.ts';

export type Instrumento = Respuesta<'/api/instrumentos'>[number];
export type Ficha = Respuesta<'/api/instrumentos/{id}'>;
export type Actuacion = Ficha['actuaciones'][number];

export const APTITUD = {
  apto: { nombre: 'Se puede usar', tono: 'bien' },
  restringido: { nombre: 'Se puede usar, con límites', tono: 'aviso' },
  pendiente: { nombre: 'Falta calibrar', tono: 'aviso' },
  vencido: { nombre: 'Calibración caducada', tono: 'alerta' },
  no_apto: { nombre: 'Mide mal', tono: 'alerta' },
  fuera_servicio: { nombre: 'Fuera de servicio', tono: 'gris' },
  retirado: { nombre: 'Retirado', tono: 'gris' },
} as const;
export const sirve = (x: Pick<Instrumento, 'aptitud'>): boolean => x.aptitud === 'apto' || x.aptitud === 'restringido';

export const TIPOS = { calibracion: 'Calibración', verificacion: 'Comprobación', ajuste: 'Ajuste' } as const;
export const RESULTADOS = {
  conforme: { nombre: 'Mide bien', tono: 'bien' },
  no_conforme: { nombre: 'Mide mal', tono: 'alerta' },
  indeterminado: { nombre: 'No se puede decidir', tono: 'aviso' },
} as const;
export const EVALUACION = {
  vale: { nombre: 'Vale', tono: 'bien' },
  repetir: { nombre: 'Hay que repetirla', tono: 'aviso' },
  no_vale: { nombre: 'No vale', tono: 'alerta' },
} as const;

/** «0 a 25 mm», o lo que se sepa. */
export function rango(x: Pick<Instrumento, 'rango_min' | 'rango_max' | 'unidad'>): string {
  if (x.rango_min === null && x.rango_max === null) return '';
  if (x.rango_max === null) return `Desde ${numero(x.rango_min!)} ${x.unidad}`;
  return x.rango_min === null
    ? `Hasta ${numero(x.rango_max)} ${x.unidad}`
    : `${numero(x.rango_min)} a ${numero(x.rango_max)} ${x.unidad}`;
}
