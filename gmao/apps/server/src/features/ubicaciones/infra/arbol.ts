import type { OpResponse } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { repetido } from '../../maestros/domain/normalizar.ts';
import { CLASES_DE_SITIO, type ClaseDeSitio, type NodoUbicacion, rutas } from '../domain/arbol.ts';

/** Lo que comparten dar de alta, cambiar, mover y juntar ubicaciones. */
export type Ubicacion = OpResponse<'getUbicaciones'>[number];

/** Todas las de la organización, con su ruta completa. */
export async function todas(db: D1Database, org: number): Promise<Ubicacion[]> {
  const { results } = await db
    .prepare(
      `SELECT u.id, u.nombre, u.padre_id, u.descripcion, u.activo, u.tipo,
         (SELECT COUNT(*) FROM activos a WHERE a.ubicacion_id = u.id) AS activos
       FROM ubicaciones u WHERE u.organizacion_id = ?`,
    )
    .bind(org)
    .all<Omit<Ubicacion, 'ruta'>>();
  const r = rutas(results);
  return results
    .map((u) => ({ ...u, ruta: r.get(u.id) ?? u.nombre }))
    .sort((a, b) => a.ruta.localeCompare(b.ruta, 'es'));
}

/** Dos ubicaciones que cuelgan del mismo sitio no pueden llamarse igual (sin mirar tildes ni mayúsculas). */
export function comprobarNombre(filas: readonly NodoUbicacion[], nombre: string, padreId: number | null, id = 0): void {
  const hermanas = filas.filter((f) => f.padre_id === padreId && f.id !== id);
  const igual = repetido(nombre, hermanas);
  if (igual) fail(409, `Ya existe la ubicación «${igual.nombre}» en ese sitio`);
}

/** Las clases de sitio que valen en una organización: las del programa y las suyas. */
export async function clasesDe(
  db: D1Database,
  org: number,
): Promise<(ClaseDeSitio & { id: number | null; activo: 0 | 1 })[]> {
  const { results } = await db
    .prepare('SELECT id, codigo, nombre, nivel, activo FROM ubicacion_tipos WHERE organizacion_id = ?')
    .bind(org)
    .all<ClaseDeSitio & { id: number; activo: 0 | 1 }>();
  return [...CLASES_DE_SITIO.map((k) => ({ ...k, id: null, activo: 1 as const })), ...results].sort(
    (a, b) => a.nivel - b.nivel || a.nombre.localeCompare(b.nombre, 'es'),
  );
}
