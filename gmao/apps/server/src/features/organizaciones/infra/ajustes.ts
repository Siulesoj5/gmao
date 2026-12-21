import { cadena } from '../domain/arbol.ts';
import { type ClaveAjuste, resolverAjustes } from '../domain/herencia.ts';
import { type FilaOrganizacion, leerAjustes } from './contexto.ts';

/** Los ajustes que valen en una organización (los suyos, los heredados de las de arriba o los que estas imponen). */
export async function ajustesDe(db: D1Database, organizacionId: number): Promise<Record<ClaveAjuste, string>> {
  const [orgs, ajustes] = await db.batch([
    db.prepare('SELECT id, codigo, nombre, padre_id, estado, entorno, origen_id FROM organizaciones'),
    db.prepare('SELECT organizacion_id, clave, valor, obligatorio FROM organizacion_ajustes'),
  ]);
  const ids = cadena((orgs?.results ?? []) as FilaOrganizacion[], organizacionId).map((o) => o.id);
  const r = resolverAjustes(ids, leerAjustes(ajustes?.results ?? []));
  return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.valor])) as Record<ClaveAjuste, string>;
}
