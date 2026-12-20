import { cadena } from '../domain/arbol.ts';
import { type ClaveAjuste, esClaveAjuste, resolverAjustes } from '../domain/herencia.ts';
import type { FilaOrganizacion } from './contexto.ts';

/** Los ajustes que valen en una organización (los suyos o los heredados de las de arriba). */
export async function ajustesDe(db: D1Database, organizacionId: number): Promise<Record<ClaveAjuste, string>> {
  const [orgs, ajustes] = await db.batch([
    db.prepare('SELECT id, codigo, nombre, padre_id, estado, entorno, origen_id FROM organizaciones'),
    db.prepare('SELECT organizacion_id, clave, valor FROM organizacion_ajustes'),
  ]);
  const ids = cadena((orgs?.results ?? []) as FilaOrganizacion[], organizacionId).map((o) => o.id);
  const r = resolverAjustes(
    ids,
    ((ajustes?.results ?? []) as { organizacion_id: number; clave: string; valor: string }[])
      .filter((a) => esClaveAjuste(a.clave))
      .map((a) => ({ organizacion_id: a.organizacion_id, clave: a.clave as ClaveAjuste, valor: a.valor })),
  );
  return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.valor])) as Record<ClaveAjuste, string>;
}
