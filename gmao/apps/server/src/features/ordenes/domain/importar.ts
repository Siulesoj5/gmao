import { fail } from '../../../shared/errors.ts';
import { normalizar } from '../../maestros/domain/normalizar.ts';

const NOMBRES: Record<string, number> = { urgente: 1, alta: 2, normal: 3, media: 3, baja: 4 };

/** La prioridad escrita en una celda: de 1 a 4 o con su nombre. Vacía: null. */
export function leerPrioridad(v: unknown): number | null {
  const t = typeof v === 'number' ? String(v) : typeof v === 'string' ? normalizar(v) : '';
  if (!t) return null;
  return /^[1-4]$/.test(t)
    ? Number(t)
    : (NOMBRES[t] ?? fail(400, `«${String(v)}» no es una prioridad: escribe urgente, alta, normal o baja`));
}
