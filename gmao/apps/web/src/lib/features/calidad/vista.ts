import type { Respuesta } from '#lib/api/client.ts';

export type NoConformidad = Respuesta<'/api/no-conformidades'>[number];
export type Ficha = Respuesta<'/api/no-conformidades/{id}'>;
export type Accion = Ficha['acciones'][number];

export const ORIGENES: Record<NoConformidad['origen'], string> = {
  trabajo: 'Un trabajo',
  recepcion: 'Material recibido',
  proveedor: 'Un proveedor',
  medicion: 'Una medida',
  auditoria: 'Una auditoría',
  cliente: 'Un cliente',
  otro: 'Otra cosa',
};
export const GRAVEDADES = {
  menor: { nombre: 'Menor', tono: 'gris' },
  mayor: { nombre: 'Mayor', tono: 'aviso' },
  critica: { nombre: 'Crítica', tono: 'alerta' },
} as const;
export const ESTADOS = {
  abierta: { nombre: 'Abierta', tono: '' },
  cerrada: { nombre: 'Cerrada', tono: 'bien' },
  duplicada: { nombre: 'Repetida', tono: 'gris' },
} as const;
export const DISPOSICIONES = {
  correccion: 'Se corrige',
  retrabajo: 'Se vuelve a hacer',
  devolucion: 'Se devuelve',
  desecho: 'Se tira',
  concesion: 'Se acepta así',
} as const;
export const QUE: Record<Ficha['cambios'][number]['que'], string> = {
  creada: 'Apuntada',
  cambiada: 'Cambiada',
  cerrada: 'Cerrada',
  reabierta: 'Abierta otra vez',
  duplicada: 'Marcada como repetida',
};

/** ¿Tenía que estar cerrada ya? */
export const tarde = (x: Pick<NoConformidad, 'estado' | 'fecha_objetivo'>, hoy: string): boolean =>
  x.estado === 'abierta' && x.fecha_objetivo !== null && x.fecha_objetivo < hoy;
