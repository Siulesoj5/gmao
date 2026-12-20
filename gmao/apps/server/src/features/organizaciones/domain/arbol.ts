import { fail } from '../../../shared/errors.ts';

/** Las organizaciones forman un árbol (grupo › empresa › centro › planta…). Reglas sin base de datos. */

export interface NodoOrganizacion {
  id: number;
  padre_id: number | null;
}

/** La organización y las de encima, de abajo arriba: [planta, empresa, grupo]. Se para si encuentra un ciclo. */
export function cadena<T extends NodoOrganizacion>(filas: readonly T[], id: number): T[] {
  const porId = new Map(filas.map((f) => [f.id, f]));
  const out: T[] = [];
  const vistos = new Set<number>();
  for (let n = porId.get(id); n && !vistos.has(n.id); n = n.padre_id === null ? undefined : porId.get(n.padre_id)) {
    vistos.add(n.id);
    out.push(n);
  }
  return out;
}

/** ¿Está `id` dentro de `raiz` (es ella o cuelga de ella, a cualquier profundidad)? */
export const dentroDe = (filas: readonly NodoOrganizacion[], id: number, raiz: number): boolean =>
  cadena(filas, id).some((n) => n.id === raiz);

/** Los id de una organización y de todas las que cuelgan de ella. */
export function rama(filas: readonly NodoOrganizacion[], raiz: number): Set<number> {
  return new Set(filas.filter((f) => dentroDe(filas, f.id, raiz)).map((f) => f.id));
}

/** Al mover una organización, no puede quedar colgando de sí misma ni de algo que cuelga de ella. */
export function comprobarPadre(filas: readonly NodoOrganizacion[], id: number, padre: number | null): void {
  if (padre === null) return;
  if (!filas.some((f) => f.id === padre)) fail(400, 'La organización de arriba no existe');
  if (dentroDe(filas, padre, id)) fail(400, 'Una organización no puede colgar de sí misma ni de las suyas');
}

/** La ruta de una organización, de arriba abajo: «Grupo › Empresa › Planta». */
export const ruta = (filas: readonly (NodoOrganizacion & { nombre: string })[], id: number): string =>
  cadena(filas, id)
    .map((n) => n.nombre)
    .reverse()
    .join(' › ');
