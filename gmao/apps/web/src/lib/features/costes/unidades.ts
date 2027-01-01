import type { Respuesta } from '#lib/api/client.ts';

export type Unidad = Respuesta<'/api/costes/unidades/{id}'>;
export type Version = Unidad['versiones'][number];
export type Recurso = Version['recursos'][number];

export const CLASES: Record<Recurso['clase'], string> = {
  mano_obra: 'Mano de obra',
  material: 'Material',
  servicio: 'Servicio de fuera',
  equipo: 'Equipo o alquiler',
  otro: 'Otra cosa',
  unidad: 'Otra unidad de obra',
};
export const ESTADOS: Record<Version['estado'], { nombre: string; tono: string }> = {
  borrador: { nombre: 'Sin aprobar', tono: 'aviso' },
  vigente: { nombre: 'En vigor', tono: 'bien' },
  sustituida: { nombre: 'Anterior', tono: 'gris' },
};
/** Cómo se llama una línea: el repuesto, la otra unidad o lo que se escribió. */
export const nombreDe = (r: Recurso, oficio: (codigo: string) => string): string =>
  r.repuesto ?? r.componente ?? (r.concepto || (r.clase === 'mano_obra' ? oficio(r.especialidad) : CLASES[r.clase]));
