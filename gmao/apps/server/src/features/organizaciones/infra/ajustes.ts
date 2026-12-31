import { cadena } from '../domain/arbol.ts';
import { type ClaveAjuste, resolverAjustes } from '../domain/herencia.ts';
import { type FilaOrganizacion, leerAjustes } from './contexto.ts';

/** Para leer los ajustes de varias organizaciones con una sola consulta. */
export async function lectorDeAjustes(
  db: D1Database,
): Promise<(organizacionId: number) => Record<ClaveAjuste, string>> {
  const [orgs, ajustes] = await db.batch([
    db.prepare('SELECT id, codigo, nombre, padre_id, estado, entorno, ambito_entorno, origen_id FROM organizaciones'),
    db.prepare('SELECT organizacion_id, clave, valor, obligatorio FROM organizacion_ajustes'),
  ]);
  const filas = (orgs?.results ?? []) as FilaOrganizacion[];
  const puestos = leerAjustes(ajustes?.results ?? []);
  return (organizacionId) => {
    const r = resolverAjustes(
      cadena(filas, organizacionId).map((o) => o.id),
      puestos,
    );
    return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.valor])) as Record<ClaveAjuste, string>;
  };
}

/** Los ajustes que valen en una organización (los suyos, los heredados de las de arriba o los que estas imponen). */
export const ajustesDe = async (db: D1Database, organizacionId: number): Promise<Record<ClaveAjuste, string>> =>
  (await lectorDeAjustes(db))(organizacionId);
