import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, optionalNumber, optionalText, text } from '../../../shared/http.ts';
import { cadena } from '../domain/arbol.ts';
import {
  CATEGORIAS_RETENCION,
  comprobarCategoria,
  MAX_DIAS_RETENCION,
  motivoBloqueo,
  type Bloqueo,
  type Politica,
} from '../domain/retencion.ts';
import { administrada, auditar, type Fila } from './comun.ts';

type C = Context<AppEnv>;

/**
 * Retención y bloqueos de una organización (ADR 0060): cuánto conserva cada categoría de datos al cerrarse, y los
 * bloqueos por investigación que impiden eliminarla. Cada cambio pide motivo y queda en la auditoría. Se monta en
 * /api/organizaciones.
 */
export const retencion = new Hono<AppEnv>();

export async function politicasDe(db: D1Database, org: number): Promise<Politica[]> {
  const { results } = await db
    .prepare('SELECT categoria, dias FROM politicas_retencion WHERE organizacion_id = ?')
    .bind(org)
    .all<Politica>();
  return results;
}

/** Los bloqueos sin levantar que alcanzan a la organización: los suyos y los de las de arriba. */
export async function bloqueosQueAlcanzan(db: D1Database, filas: readonly Fila[], org: number): Promise<string | null> {
  const ambito = cadena(filas, org).map((o) => o.id);
  const { results } = await db
    .prepare(
      `SELECT id, organizacion_id, categoria, motivo, expediente FROM bloqueos_retencion
       WHERE levantado IS NULL AND organizacion_id IN (SELECT value FROM json_each(?))`,
    )
    .bind(JSON.stringify(ambito))
    .all<Bloqueo>();
  return motivoBloqueo(results, ambito);
}

retencion.get('/:id/retencion', async (c) => {
  const db = c.env.DB;
  const { org } = await administrada(c);
  const [politicas, bloqueos] = await Promise.all([
    db
      .prepare(
        `SELECT x.categoria, x.dias, x.base, x.cambiada, p.nombre AS cambiada_por FROM politicas_retencion x
         LEFT JOIN usuarios p ON p.id = x.cambiada_por WHERE x.organizacion_id = ? ORDER BY x.categoria`,
      )
      .bind(org.id)
      .all<OpResponse<'getOrganizacionesByIdRetencion'>['politicas'][number]>(),
    db
      .prepare(
        `SELECT b.id, b.categoria, b.motivo, b.expediente, b.puesto, p.nombre AS puesto_por, b.levantado,
           l.nombre AS levantado_por, b.motivo_levantar
         FROM bloqueos_retencion b LEFT JOIN usuarios p ON p.id = b.puesto_por LEFT JOIN usuarios l ON l.id = b.levantado_por
         WHERE b.organizacion_id = ? ORDER BY b.levantado IS NOT NULL, b.id DESC`,
      )
      .bind(org.id)
      .all<OpResponse<'getOrganizacionesByIdRetencion'>['bloqueos'][number]>(),
  ]);
  return reply<'getOrganizacionesByIdRetencion'>(c, {
    categorias: Object.entries(CATEGORIAS_RETENCION).map(([clave, nombre]) => ({ clave, nombre })),
    politicas: politicas.results,
    bloqueos: bloqueos.results,
  });
});

/** Poner, cambiar o quitar (sin días) la retención de una categoría. */
retencion.post('/:id/retencion', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const { org } = await administrada(c);
  const b = await readOpBody<'postOrganizacionesByIdRetencion'>(c);
  const categoria = comprobarCategoria(b.categoria);
  const dias = optionalNumber(b.dias, 'Días', 1, MAX_DIAS_RETENCION);
  const motivo = text(b.motivo, 'el motivo', 300);
  const antes = await db
    .prepare('SELECT dias, base FROM politicas_retencion WHERE organizacion_id = ? AND categoria = ?')
    .bind(org.id, categoria)
    .first<{ dias: number; base: string }>();
  if (dias === null) {
    if (!antes) fail(404, 'Esa categoría no tiene retención');
    await db.batch([
      db.prepare('DELETE FROM politicas_retencion WHERE organizacion_id = ? AND categoria = ?').bind(org.id, categoria),
      auditar(c, org, 'retencion.quitada', `${categoria}: eran ${antes.dias} días (${antes.base})`, motivo),
    ]);
    return reply<'postOrganizacionesByIdRetencion'>(c, { ok: true });
  }
  const base = text(b.base, 'la base (qué obligación o decisión lo pide)', 200);
  await db.batch([
    db
      .prepare(
        `INSERT INTO politicas_retencion (organizacion_id, categoria, dias, base, cambiada, cambiada_por)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (organizacion_id, categoria) DO UPDATE SET dias = excluded.dias, base = excluded.base,
           cambiada = excluded.cambiada, cambiada_por = excluded.cambiada_por`,
      )
      .bind(org.id, categoria, Math.round(dias), base, nowStamp(), u.id),
    auditar(
      c,
      org,
      'retencion.cambiada',
      `${categoria}: ${antes ? `${antes.dias} → ` : ''}${Math.round(dias)} días (${base})`,
      motivo,
    ),
  ]);
  return reply<'postOrganizacionesByIdRetencion'>(c, { ok: true });
});

/** Poner un bloqueo por investigación: mientras no se levante, la organización no se elimina. */
retencion.post('/:id/bloqueos', async (c) => {
  const db = c.env.DB;
  const { org } = await administrada(c);
  const b = await readOpBody<'postOrganizacionesByIdBloqueos'>(c);
  const categoria = b.categoria === undefined || b.categoria === null ? null : comprobarCategoria(b.categoria);
  const motivo = text(b.motivo, 'el motivo', 300);
  const expediente = optionalText(b.expediente, 100);
  const [fila] = await db.batch([
    db
      .prepare(
        `INSERT INTO bloqueos_retencion (organizacion_id, categoria, motivo, expediente, puesto, puesto_por)
         VALUES (?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(org.id, categoria, motivo, expediente, nowStamp(), c.get('user').id),
    auditar(
      c,
      org,
      'bloqueo.puesto',
      `${categoria ?? 'todo'}${expediente ? `, expediente ${expediente}` : ''}`,
      motivo,
    ),
  ]);
  return reply<'postOrganizacionesByIdBloqueos'>(c, { id: (fila!.results[0] as { id: number }).id }, 201);
});

retencion.post('/:id/bloqueos/:bid/levantar', async (c: C) => {
  const db = c.env.DB;
  const { org } = await administrada(c);
  const b = await readOpBody<'postOrganizacionesByIdBloqueosByBidLevantar'>(c);
  const motivo = text(b.motivo, 'el motivo', 300);
  const r = await db
    .prepare(
      `UPDATE bloqueos_retencion SET levantado = ?, levantado_por = ?, motivo_levantar = ?
       WHERE id = ? AND organizacion_id = ? AND levantado IS NULL`,
    )
    .bind(nowStamp(), c.get('user').id, motivo, Number(c.req.param('bid')), org.id)
    .run();
  if (!r.meta.changes) fail(404, 'Ese bloqueo no existe o ya está levantado');
  await auditar(c, org, 'bloqueo.levantado', `Bloqueo ${c.req.param('bid')}`, motivo).run();
  return reply<'postOrganizacionesByIdBloqueosByBidLevantar'>(c, { ok: true });
});
