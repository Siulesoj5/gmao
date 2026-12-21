import { fail } from '../../../shared/errors.ts';

/** Las ubicaciones forman un árbol: nave → zona → puesto. Reglas sin base de datos. */

export interface NodoUbicacion {
  id: number;
  nombre: string;
  padre_id: number | null;
}

/** La ruta completa de cada ubicación, de la raíz a la hoja: «Nave 1 › Zona de torneado». */
export function rutas(filas: readonly NodoUbicacion[]): Map<number, string> {
  const porId = new Map(filas.map((f) => [f.id, f]));
  const out = new Map<number, string>();
  for (const f of filas) {
    const partes: string[] = [];
    const vistos = new Set<number>();
    for (let n: NodoUbicacion | undefined = f; n && !vistos.has(n.id); n = porId.get(n.padre_id ?? 0)) {
      vistos.add(n.id);
      partes.unshift(n.nombre);
    }
    out.set(f.id, partes.join(' › '));
  }
  return out;
}

/** Los id de una ubicación y de todo lo que cuelga de ella. */
export function descendientes(filas: readonly NodoUbicacion[], id: number): Set<number> {
  const out = new Set([id]);
  let crece = true;
  while (crece) {
    crece = false;
    for (const f of filas) {
      if (f.padre_id !== null && out.has(f.padre_id) && !out.has(f.id)) {
        out.add(f.id);
        crece = true;
      }
    }
  }
  return out;
}

/** Una ubicación no puede colgar de sí misma ni de algo que cuelga de ella (se haría un bucle). */
export function comprobarPadre(filas: readonly NodoUbicacion[], id: number, padreId: number | null): void {
  if (padreId === null) return;
  if (!filas.some((f) => f.id === padreId)) fail(400, 'Esa ubicación de arriba no existe');
  if (descendientes(filas, id).has(padreId)) fail(400, 'Una ubicación no puede ir dentro de sí misma');
}
