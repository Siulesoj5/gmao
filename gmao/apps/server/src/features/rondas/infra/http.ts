import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { conPermiso, filtroActivos, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { flag, optionalText, param, text } from '../../../shared/http.ts';
import { COLUMNAS_PUNTO, conEstado, DESDE_PUNTO, type PuntoBase } from '../../preventivo/infra/puntos.ts';

const hoy = () => new Date().toISOString().slice(0, 10);

/**
 * Rondas de medida: una lista ordenada de puntos de medida que alguien recorre por la planta (por ejemplo, «Ronda de
 * vibraciones del lunes»). Cada medida se apunta con POST /api/puntos/{id}/lecturas, como siempre, para que salten las
 * órdenes condicionales y predictivas en el momento. Se monta en /api/rondas.
 */
export const rondas = new Hono<AppEnv>();
rondas.use('*', conPermiso('preventivo.medir'));

rondas.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT r.id, r.nombre, r.descripcion, r.activo,
       (SELECT COUNT(*) FROM ronda_puntos rp WHERE rp.ronda_id = r.id) AS puntos,
       (SELECT COUNT(*) FROM ronda_puntos rp JOIN puntos_medida p ON p.id = rp.punto_id
        WHERE rp.ronda_id = r.id AND p.activo = 1 AND COALESCE(
          date((SELECT MAX(l.fecha) FROM lecturas l WHERE l.punto_id = p.id), '+' || p.frecuencia_dias || ' days') <= ?,
          1)) AS toca_medir
     FROM rondas r WHERE r.organizacion_id = ? ORDER BY r.activo DESC, r.nombre`,
  )
    .bind(hoy(), orgDe(c.get('user')))
    .all<OpResponse<'getRondas'>[number]>();
  return reply<'getRondas'>(c, results);
});

/** Una ronda con sus puntos en el orden del recorrido y el estado de cada uno (última medida, si toca medir…). */
rondas.get('/:id', async (c) => {
  const db = c.env.DB;
  const r =
    (await db
      .prepare('SELECT id, nombre, descripcion, activo FROM rondas WHERE id = ? AND organizacion_id = ?')
      .bind(param(c), orgDe(c.get('user')))
      .first<{ id: number; nombre: string; descripcion: string; activo: 0 | 1 }>()) ?? fail(404, 'Esa ronda no existe');
  const { results } = await db
    .prepare(
      `SELECT ${COLUMNAS_PUNTO} ${DESDE_PUNTO} JOIN ronda_puntos rp ON rp.punto_id = p.id
       WHERE rp.ronda_id = ? AND ${filtroActivos(c.get('user'))} ORDER BY rp.posicion`,
    )
    .bind(r.id)
    .all<PuntoBase>();
  return reply<'getRondasById'>(c, { ...r, puntos: await Promise.all(results.map((p) => conEstado(db, p))) });
});

async function campos(db: D1Database, b: Record<string, unknown>, u: SessionUser) {
  if (!Array.isArray(b.puntos) || b.puntos.length === 0) fail(400, 'Añade al menos un punto de medida a la ronda');
  const puntos = [...new Set(b.puntos.map(Number))];
  if (puntos.length > 200 || puntos.some((n) => !Number.isInteger(n) || n <= 0)) fail(400, 'Puntos no válidos');
  const { results } = await db
    .prepare(
      `SELECT p.id FROM puntos_medida p JOIN activos a ON a.id = p.activo_id
       WHERE p.id IN (${puntos.map(() => '?').join(', ')}) AND ${filtroActivos(u)}`,
    )
    .bind(...puntos)
    .all<{ id: number }>();
  if (results.length !== puntos.length) fail(400, 'Algún punto de medida no existe');
  return {
    nombre: text(b.nombre, 'el nombre', 120),
    descripcion: optionalText(b.descripcion, 2000),
    activo: flag(b.activo, true),
    puntos,
  };
}

const sentenciasPuntos = (db: D1Database, id: number, puntos: number[]) => [
  db.prepare('DELETE FROM ronda_puntos WHERE ronda_id = ?').bind(id),
  ...puntos.map((p, i) =>
    db.prepare('INSERT INTO ronda_puntos (ronda_id, punto_id, posicion) VALUES (?, ?, ?)').bind(id, p, i + 1),
  ),
];

rondas.post('/', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const db = c.env.DB;
  const f = await campos(db, await readOpBody<'postRondas'>(c), c.get('user'));
  const fila = await db
    .prepare('INSERT INTO rondas (nombre, descripcion, activo, organizacion_id) VALUES (?, ?, ?, ?) RETURNING id')
    .bind(f.nombre, f.descripcion, f.activo, orgDe(c.get('user')))
    .first<{ id: number }>();
  await db.batch(sentenciasPuntos(db, fila!.id, f.puntos));
  return reply<'postRondas'>(c, { id: fila!.id }, 201);
});

rondas.put('/:id', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const db = c.env.DB;
  const id = param(c);
  const f = await campos(db, await readOpBody<'putRondasById'>(c), c.get('user'));
  const r = await db
    .prepare('UPDATE rondas SET nombre = ?, descripcion = ?, activo = ? WHERE id = ? AND organizacion_id = ?')
    .bind(f.nombre, f.descripcion, f.activo, id, orgDe(c.get('user')))
    .run();
  if (!r.meta.changes) fail(404, 'Esa ronda no existe');
  await db.batch(sentenciasPuntos(db, id, f.puntos));
  return reply<'putRondasById'>(c, { ok: true });
});
