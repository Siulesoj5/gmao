import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { oneOf, optionalText, param, text } from '../../../shared/http.ts';
import { buscarActivo } from './d1-repo.ts';

/**
 * Los números que una máquina tiene en otros sitios: el programa de la empresa, el inventario, una etiqueta antigua. Se
 * la encuentra por ellos en el buscador. Su código de siempre no cambia. Se monta en /api/activos.
 */
export const externos = new Hono<AppEnv>();
const TIPOS = ['erp', 'inventario', 'etiqueta', 'fabricante', 'otro'] as const;

externos.get('/:id/externos', async (c) => {
  requirePermiso(c, 'activos.ver');
  const a = await buscarActivo(c.env.DB, param(c), c.get('user'));
  const { results } = await c.env.DB.prepare(
    'SELECT id, tipo, origen, valor FROM activo_externos WHERE activo_id = ? ORDER BY tipo, origen, valor',
  )
    .bind(a.id)
    .all<OpResponse<'getActivosByIdExternos'>[number]>();
  return reply<'getActivosByIdExternos'>(c, results);
});

externos.post('/:id/externos', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const u = c.get('user');
  const a = await buscarActivo(db, param(c), u);
  const b = await readOpBody<'postActivosByIdExternos'>(c);
  const tipo = oneOf(b.tipo, TIPOS, 'De qué es');
  const origen = optionalText(b.origen, 60);
  const valor = text(b.valor, 'el número', 60);
  // El mismo número del mismo sitio no puede ser de dos máquinas. Los del fabricante sí se repiten entre marcas.
  const otra =
    tipo === 'fabricante'
      ? null
      : await db
          .prepare(
            `SELECT a.codigo, ${filtroActivos(u)} AS visible FROM activo_externos x JOIN activos a ON a.id = x.activo_id
             WHERE x.valor = ? COLLATE NOCASE AND x.tipo = ? AND x.origen = ? COLLATE NOCASE
               AND a.organizacion_id = (SELECT organizacion_id FROM activos WHERE id = ?) LIMIT 1`,
          )
          .bind(valor, tipo, origen, a.id)
          .first<{ codigo: string; visible: 0 | 1 }>();
  if (otra) fail(409, otra.visible ? `Ese número ya lo tiene ${otra.codigo}` : 'Ese número ya lo tiene otra máquina');
  const r = await db
    .prepare(
      'INSERT OR IGNORE INTO activo_externos (activo_id, tipo, origen, valor, creado_por) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(a.id, tipo, origen, valor, u.id)
    .run();
  if (!r.meta.changes) fail(409, 'Ese número ya está apuntado');
  await auditar(c, { accion: 'activo.numero', objeto: `activo:${a.id}`, detalle: `${a.codigo}: ${valor}` }).run();
  return reply<'postActivosByIdExternos'>(c, { id: r.meta.last_row_id }, 201);
});

externos.delete('/:id/externos/:externo', async (c) => {
  requirePermiso(c, 'activos.editar');
  const a = await buscarActivo(c.env.DB, param(c), c.get('user'));
  const r = await c.env.DB.prepare('DELETE FROM activo_externos WHERE id = ? AND activo_id = ? RETURNING valor')
    .bind(param(c, 'externo'), a.id)
    .first<{ valor: string }>();
  if (!r) fail(404, 'Ese número ya no está');
  await auditar(c, {
    ...{ accion: 'activo.numero', objeto: `activo:${a.id}`, detalle: `${a.codigo}: quitado ${r.valor}` },
  }).run();
  return reply<'deleteActivosByIdExternosByExterno'>(c, { ok: true });
});
