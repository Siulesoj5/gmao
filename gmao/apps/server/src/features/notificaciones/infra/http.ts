import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, param } from '../../../shared/http.ts';

/** Los avisos de cada persona: los suyos y nada más. Se monta en /api/notificaciones. */
export const notificaciones = new Hono<AppEnv>();

notificaciones.get('/', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const { results } = await db
    .prepare(
      `SELECT id, tipo, texto, enlace, creada, leida FROM notificaciones WHERE usuario_id = ?
       ORDER BY id DESC LIMIT 50`,
    )
    .bind(u.id)
    .all<{ id: number; tipo: string; texto: string; enlace: string; creada: string; leida: string | null }>();
  const sin = await db
    .prepare('SELECT COUNT(*) AS n FROM notificaciones WHERE usuario_id = ? AND leida IS NULL')
    .bind(u.id)
    .first<{ n: number }>();
  return reply<'getNotificaciones'>(c, { sin_leer: sin?.n ?? 0, lista: results });
});

/** Marca como leídas las que se digan, o todas. */
notificaciones.post('/leidas', async (c) => {
  const u = c.get('user');
  const b = await readOpBody<'postNotificacionesLeidas'>(c);
  const ids = Array.isArray(b.ids) ? b.ids.map(Number).filter((n) => Number.isInteger(n) && n > 0) : null;
  const sql = `UPDATE notificaciones SET leida = ? WHERE usuario_id = ? AND leida IS NULL${
    ids ? ` AND id IN (${ids.map(() => '?').join(', ') || 'NULL'})` : ''
  }`;
  await c.env.DB.prepare(sql)
    .bind(nowStamp(), u.id, ...(ids ?? []))
    .run();
  return reply<'postNotificacionesLeidas'>(c, { ok: true });
});

/** Vuelve a dejar un aviso como no leído (solo los propios). */
notificaciones.post('/:id/no-leida', async (c) => {
  const r = await c.env.DB.prepare('UPDATE notificaciones SET leida = NULL WHERE id = ? AND usuario_id = ?')
    .bind(param(c), c.get('user').id)
    .run();
  if (!r.meta.changes) fail(404, 'Ese aviso no existe');
  return reply<'postNotificacionesByIdNoLeida'>(c, { ok: true });
});

/** Borra un aviso de la campana (solo los propios). Lo que avisaba sigue donde estaba. */
notificaciones.delete('/:id', async (c) => {
  const r = await c.env.DB.prepare('DELETE FROM notificaciones WHERE id = ? AND usuario_id = ?')
    .bind(param(c), c.get('user').id)
    .run();
  if (!r.meta.changes) fail(404, 'Ese aviso no existe');
  return reply<'deleteNotificacionesById'>(c, { ok: true });
});
