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
export const IMPACTOS = {
  seguridad: 'Seguridad',
  ambiente: 'Ambiente',
  produccion: 'Producción',
  coste: 'Coste',
  calidad: 'Calidad',
} as const;
export const CUANTO = { no: 'No', poco: 'Poco', mucho: 'Mucho' } as const;
/** «Seguridad: mucho · Coste: poco», y lo que nadie ha valorado, aparte. */
export function perjuicio(x: Pick<Ficha, `impacto_${keyof typeof IMPACTOS}`>): string | null {
  const todos = Object.entries(IMPACTOS).map(([k, n]) => [n, x[`impacto_${k as keyof typeof IMPACTOS}`]] as const);
  const dichos = todos.flatMap(([n, v]) => (v ? `${n}: ${CUANTO[v].toLowerCase()}` : []));
  const faltan = todos.flatMap(([n, v]) => (v ? [] : n.toLowerCase()));
  if (!dichos.length) return null;
  return [...dichos, ...(faltan.length ? [`sin valorar: ${faltan.join(', ')}`] : [])].join(' · ');
}
export const TIPOS_ALCANCE = {
  maquina: 'Una máquina',
  orden: 'Una orden',
  aparato: 'Un aparato de medida',
  lote: 'Un lote u otra cosa',
  relacionada: 'Otra no conformidad',
} as const;
export const RELACIONES = { repetida: 'Repetida de esta', relacionada: 'Enlazada', parecida: 'Parecida' } as const;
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
