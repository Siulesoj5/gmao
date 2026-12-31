import type { Respuesta } from '#lib/api/client.ts';

/** Títulos, carnés y autorizaciones de una persona. */
export type Papel = Respuesta<'/api/habilitaciones/mias'>[number];
export type Estado = Papel['estado'];

export const CLASES: Record<NonNullable<Papel['clase']>, string> = {
  norma: 'Carné o formación que pide una norma',
  titulo: 'Título o certificado profesional',
  empresa: 'Autorización de la empresa',
  otra: 'Otra cosa',
};

/** Cómo está hoy, en una palabra y con su color. */
export function comoEsta(p: Pick<Papel, 'estado' | 'desde' | 'caduca'>, hoy: string): { nombre: string; tono: string } {
  if (p.estado === 'pendiente') return { nombre: 'Falta comprobarlo', tono: 'aviso' };
  if (p.estado === 'suspendida') return { nombre: 'Suspendido', tono: 'alerta' };
  if (p.estado === 'retirada') return { nombre: 'Retirado', tono: 'gris' };
  if (p.caduca !== null && p.caduca < hoy) return { nombre: 'Caducado', tono: 'alerta' };
  if (p.desde !== null && p.desde > hoy) return { nombre: 'Todavía no vale', tono: 'gris' };
  return { nombre: 'Vale', tono: 'bien' };
}
