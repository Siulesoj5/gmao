import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { flag, nowStamp, oneOf, optionalId, optionalText, param } from '../../../shared/http.ts';
import { buscarActivo } from './d1-repo.ts';

/**
 * Lo que une a dos máquinas sin que una forme parte de la otra: alimenta, depende, controla o se sustituyen. Sirve para
 * saber a qué puede afectar una parada. Informa: nunca cambia el estado de ninguna. Se monta en /api/activos.
 */
export const enlaces = new Hono<AppEnv>();

const TIPOS = ['alimenta', 'depende', 'controla', 'sustituye'] as const;
type Enlaces = OpResponse<'getActivosByIdEnlaces'>;

enlaces.get('/:id/enlaces', async (c) => {
  requirePermiso(c, 'activos.ver');
  const db = c.env.DB;
  const u = c.get('user');
  const { id } = await buscarActivo(db, param(c), u);
  const [lista, afecta] = await Promise.all([
    db
      .prepare(
        `SELECT x.id, x.tipo, x.otro_id = ?1 AS al_reves, x.nota, a.id AS activo_id, a.codigo, a.nombre, a.estado
         FROM activo_enlaces x JOIN activos a ON a.id = CASE x.activo_id WHEN ?1 THEN x.otro_id ELSE x.activo_id END
         WHERE (x.activo_id = ?1 OR x.otro_id = ?1) AND x.quitado IS NULL AND ${filtroActivos(u)} ORDER BY x.tipo, a.codigo`,
      )
      .bind(id)
      .all<Enlaces['enlaces'][number]>(),
    // Siguiendo los enlaces de una en otra. UNION: aunque se alimenten en círculo, cada una sale una vez por distancia.
    db
      .prepare(
        `WITH RECURSIVE cadena (id, pasos) AS (
           SELECT ?1, 0 UNION SELECT CASE x.tipo WHEN 'depende' THEN x.activo_id ELSE x.otro_id END, k.pasos + 1
           FROM cadena k JOIN activo_enlaces x
             ON (x.activo_id = k.id AND x.tipo IN ('alimenta', 'controla')) OR (x.otro_id = k.id AND x.tipo = 'depende')
           WHERE x.quitado IS NULL AND k.pasos < 10)
         SELECT a.id, a.codigo, a.nombre, a.estado, MIN(k.pasos) AS pasos FROM cadena k JOIN activos a ON a.id = k.id
         WHERE a.id <> ?1 AND a.estado <> 'baja' AND ${filtroActivos(u)} GROUP BY a.id ORDER BY pasos, a.codigo LIMIT 100`,
      )
      .bind(id)
      .all<Enlaces['afecta'][number]>(),
  ]);
  return reply<'getActivosByIdEnlaces'>(c, { enlaces: lista.results, afecta: afecta.results });
});

enlaces.post('/:id/enlaces', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const u = c.get('user');
  const a = await buscarActivo(db, param(c), u);
  const b = await readOpBody<'postActivosByIdEnlaces'>(c);
  const tipo = oneOf(b.tipo, TIPOS, 'Qué las une');
  const otro = await buscarActivo(
    db,
    optionalId(b.otro_id, 'La otra máquina') ?? fail(400, 'Elige la otra máquina'),
    u,
  );
  if (otro.id === a.id) fail(400, 'Elige otra máquina');
  if (a.estado === 'baja' || otro.estado === 'baja') fail(400, 'Una de las dos está de baja');
  const nota = optionalText(b.nota, 300);
  const girar = tipo === 'sustituye' ? a.id > otro.id : flag(b.al_reves, false) === 1;
  const [de, hacia] = girar ? [otro, a] : [a, otro];
  const r = await db
    .prepare(`INSERT OR IGNORE INTO activo_enlaces (activo_id, tipo, otro_id, nota, creado_por) VALUES (?, ?, ?, ?, ?)`)
    .bind(de.id, tipo, hacia.id, nota, u.id)
    .run();
  if (!r.meta.changes) fail(409, 'Eso ya está apuntado');
  await auditar(c, {
    ...{ accion: 'activo.enlace', objeto: `activo:${a.id}`, detalle: `${de.codigo} ${tipo} ${hacia.codigo}` },
  }).run();
  return reply<'postActivosByIdEnlaces'>(c, { id: r.meta.last_row_id }, 201);
});

enlaces.delete('/:id/enlaces/:enlace', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const u = c.get('user');
  const a = await buscarActivo(db, param(c), u);
  const r = await db
    .prepare(
      `UPDATE activo_enlaces SET quitado = ?, quitado_por = ?
       WHERE id = ? AND quitado IS NULL AND (activo_id = ? OR otro_id = ?)`,
    )
    .bind(nowStamp(), u.id, param(c, 'enlace'), a.id, a.id)
    .run();
  if (!r.meta.changes) fail(404, 'Eso ya no está apuntado');
  await auditar(c, { accion: 'activo.enlace', objeto: `activo:${a.id}`, detalle: `${a.codigo}: quitado` }).run();
  return reply<'deleteActivosByIdEnlacesByEnlace'>(c, { ok: true });
});
