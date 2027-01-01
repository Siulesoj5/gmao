import type { Respuesta } from '#lib/api/client.ts';

type Papel = Respuesta<'/api/papeles/de/{id}'>['papeles'][number];

/** Cómo está un papel hoy. Uno que valía y ha caducado ya no vale. */
export function estadoPapel(x: Pick<Papel, 'estado' | 'hasta'>, hoy: string): { nombre: string; tono: string } {
  if (x.estado === 'no_vale') return { nombre: 'No vale', tono: 'gris' };
  if (x.hasta && x.hasta < hoy) return { nombre: 'Caducado', tono: 'alerta' };
  return x.estado === 'vale' ? { nombre: 'Vale', tono: 'bien' } : { nombre: 'Por revisar', tono: 'aviso' };
}
