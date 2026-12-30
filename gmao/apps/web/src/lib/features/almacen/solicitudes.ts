import type { Respuesta } from '#lib/api/client.ts';

export type Solicitud = Respuesta<'/api/almacen/solicitudes/{id}'>;
export type Revision = Respuesta<'/api/almacen/revisiones'>[number];

/** Cómo va una solicitud de compra, con el color de su chapa. */
export const SITUACIONES: Record<Solicitud['situacion'], { nombre: string; tono: string }> = {
  pendiente: { nombre: 'Por decidir', tono: 'aviso' },
  aprobada: { nombre: 'Aprobada, por pedir', tono: '' },
  pedida: { nombre: 'Pedida', tono: '' },
  recibida: { nombre: 'Ha llegado', tono: 'bien' },
  rechazada: { nombre: 'No se compra', tono: 'alerta' },
  cancelada: { nombre: 'Cancelada', tono: 'gris' },
};

export const PASOS: Record<Solicitud['pasos'][number]['paso'], string> = {
  enviada: 'La pidió',
  corregida: 'La corrigió',
  aprobada: 'La aprobó',
  rechazada: 'No la aprobó',
  cancelada: 'La canceló',
};

export const DESTINOS: Record<NonNullable<Revision['destino']>, string> = {
  reponer: 'Se devuelve y lo reponen',
  devolver: 'Se devuelve y no se repone',
  desechar: 'Se tira',
};
