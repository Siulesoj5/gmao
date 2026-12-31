import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { nowStamp, oneOf } from '../../../shared/http.ts';
import { cadena } from '../domain/arbol.ts';
import {
  leerPersonalizacion,
  type NivelPersonalizacion,
  PERFILES,
  type Personalizacion,
  resolverInterfaz,
} from '../domain/interfaz.ts';
import { administrada, auditar } from './comun.ts';

/**
 * Personalizar la interfaz de una organización, para todos o por perfil (ADR 0202). La gestiona quien administra la
 * organización. Se monta en /api/organizaciones.
 */
export const interfaz = new Hono<AppEnv>();

type Fila = { organizacion_id: number; perfil: string; ocultas: string; inicio: string | null };
const nivel = (f: Fila): NivelPersonalizacion => ({
  organizacion_id: f.organizacion_id,
  perfil: f.perfil,
  ocultas: JSON.parse(f.ocultas) as NivelPersonalizacion['ocultas'],
  inicio: f.inicio as NivelPersonalizacion['inicio'],
});

/** Los niveles guardados en estas organizaciones. */
export async function niveles(db: D1Database, ids: readonly number[]): Promise<NivelPersonalizacion[]> {
  const { results } = await db
    .prepare(
      `SELECT organizacion_id, perfil, ocultas, inicio FROM personalizacion_interfaz
        WHERE organizacion_id IN (SELECT value FROM json_each(?))`,
    )
    .bind(JSON.stringify(ids))
    .all<Fila>();
  return results.map(nivel);
}

/** Lo que vale en la organización `id` para el perfil `rol`, con todo lo que viene de arriba. */
export async function interfazPara(db: D1Database, ids: readonly number[], rol: string): Promise<Personalizacion> {
  const perfil = (PERFILES as readonly string[]).includes(rol) ? (rol as (typeof PERFILES)[number]) : '';
  return resolverInterfaz(ids, await niveles(db, ids), perfil);
}

interfaz.get('/:id/interfaz', async (c) => {
  const { org, filas } = await administrada(c);
  const ids = cadena(filas, org.id).map((o) => o.id);
  const todos = await niveles(c.env.DB, ids);
  // `cadena` va de abajo arriba: la primera es la propia.
  const arriba = ids.slice(1);
  const propio = (perfil: string) => todos.find((n) => n.organizacion_id === org.id && n.perfil === perfil);
  const perfiles = ['', ...PERFILES] as const;
  return reply<'getOrganizacionesByIdInterfaz'>(
    c,
    perfiles.map((perfil) => ({
      perfil,
      propio: { ocultas: propio(perfil)?.ocultas ?? [], inicio: propio(perfil)?.inicio ?? null },
      // Lo que ya viene de las organizaciones de arriba: aquí no se puede quitar.
      heredado: resolverInterfaz(arriba, todos, perfil),
      efectivo: resolverInterfaz(ids, todos, perfil),
    })) as OpResponse<'getOrganizacionesByIdInterfaz'>,
  );
});

interfaz.put('/:id/interfaz', async (c) => {
  const { org } = await administrada(c);
  const b = await readOpBody<'putOrganizacionesByIdInterfaz'>(c);
  const perfil = oneOf(b.perfil ?? '', ['', ...PERFILES], 'Perfil');
  const p = leerPersonalizacion(b);
  const db = c.env.DB;
  const u = c.get('user');
  const vacio = p.ocultas.length === 0 && p.inicio === null;
  await db.batch([
    vacio
      ? db.prepare('DELETE FROM personalizacion_interfaz WHERE organizacion_id = ? AND perfil = ?').bind(org.id, perfil)
      : db
          .prepare(
            `INSERT INTO personalizacion_interfaz (organizacion_id, perfil, ocultas, inicio, cambiada, cambiada_por)
             VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT (organizacion_id, perfil) DO UPDATE
               SET ocultas = excluded.ocultas, inicio = excluded.inicio, cambiada = excluded.cambiada,
                   cambiada_por = excluded.cambiada_por`,
          )
          .bind(org.id, perfil, JSON.stringify(p.ocultas), p.inicio, nowStamp(), u.id),
    auditar(
      c,
      org,
      'organizacion.interfaz',
      `${perfil ? `Perfil ${perfil}` : 'Todos'}: ${p.ocultas.length ? `oculta ${p.ocultas.join(', ')}` : 'no oculta nada'}${
        p.inicio ? `; abre en ${p.inicio}` : ''
      }`,
    ),
  ]);
  return reply<'putOrganizacionesByIdInterfaz'>(c, { ok: true });
});
