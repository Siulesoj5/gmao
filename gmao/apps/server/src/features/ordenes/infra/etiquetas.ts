import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { param } from '../../../shared/http.ts';
import { buscarOrden } from './d1-repo.ts';
import { codigosDe } from './que-se-nota.ts';

/**
 * Etiquetas de las órdenes, para juntarlas y encontrarlas. No cambian la orden ni demuestran nada (ADR 0098). Se monta
 * en /api/ordenes.
 */
export const etiquetas = new Hono<AppEnv>();

const MAXIMO = 10;

etiquetas.put('/:id/etiquetas', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const o = await buscarOrden(db, param(c), u);
  const b = await readOpBody<'putOrdenesByIdEtiquetas'>(c);
  if (!Array.isArray(b.etiquetas) || b.etiquetas.length > MAXIMO) fail(400, `Como mucho ${MAXIMO} etiquetas`);
  const quiere = [...new Set(b.etiquetas.map(String))];
  const ya = o.etiquetas.map((e) => e.codigo);
  const nuevas = quiere.filter((e) => !ya.includes(e));
  if (nuevas.length) {
    // Una que ya tenía vale aunque se haya dado de baja.
    const valen = new Set((await codigosDe(db, u, 'etiquetas')).map((f) => f.codigo));
    if (nuevas.some((e) => !valen.has(e))) fail(400, 'Esa etiqueta no está en la lista');
  }
  const quitadas = ya.filter((e) => !quiere.includes(e));
  if (nuevas.length || quitadas.length)
    await db.batch([
      db
        .prepare('DELETE FROM orden_etiquetas WHERE orden_id = ? AND etiqueta IN (SELECT value FROM json_each(?))')
        .bind(o.id, JSON.stringify(quitadas)),
      db
        .prepare(
          `INSERT INTO orden_etiquetas (orden_id, etiqueta, puesta_por) SELECT ?, value, ? FROM json_each(?) WHERE true
           ON CONFLICT DO NOTHING`,
        )
        .bind(o.id, u.id, JSON.stringify(nuevas)),
      auditar(c, {
        ...{ organizacion_id: orgDe(u), accion: 'ordenes.etiquetas', modulo: 'ordenes', objeto: `orden:${o.id}` },
        detalle: [...nuevas.map((e) => `+${e}`), ...quitadas.map((e) => `-${e}`)].join(' '),
      }),
    ]);
  return reply<'putOrdenesByIdEtiquetas'>(c, { ok: true });
});
