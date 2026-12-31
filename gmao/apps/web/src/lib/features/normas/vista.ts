import type { Respuesta } from '#lib/api/client.ts';

/** Leyes, normas y requisitos que se aplican. */
export type Norma = Respuesta<'/api/normas/{id}'>;
export type Origen = Norma['origen'];

export const ORIGENES: Record<Origen, string> = {
  ley: 'Ley o reglamento',
  norma: 'Norma técnica',
  cliente: 'Lo pide un cliente',
  fabricante: 'Lo pide el fabricante',
  propio: 'Lo decidimos nosotros',
};
export const SITUACIONES: Record<Norma['situacion'], { nombre: string; tono: string }> = {
  vale: { nombre: 'Se aplica', tono: 'bien' },
  por_empezar: { nombre: 'Empieza más adelante', tono: '' },
  sin_aprobar: { nombre: 'Sin aprobar', tono: 'aviso' },
  retirada: { nombre: 'Ya no se aplica', tono: 'gris' },
};
