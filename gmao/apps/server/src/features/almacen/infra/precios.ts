import { Hono } from 'hono';
import { type OpResponse, reply } from '../../../shared/contract.ts';
import { param } from '../../../shared/http.ts';
import type { AppEnv } from '../../../env.ts';

/**
 * Lo que ha pedido cada proveedor por un repuesto, con la fecha desde la que vale, de dónde sale y quién lo apuntó.
 */
export const precios = new Hono<AppEnv>();

/** Guarda el precio, el plazo y la forma de venta de hoy de esos repuestos, solo si han cambiado. */
export const sentenciaPrecios = (
  db: D1Database,
  repuestos: readonly number[],
  x: { desde: string; origen: string; usuario: number },
) =>
  db
    .prepare(
      `INSERT INTO precios_de_compra (repuesto_id, proveedor_id, marca, referencia_fabricante, precio, plazo_dias, lote,
         envase, desde, origen, usuario_id)
       SELECT n.repuesto_id, n.proveedor_id, n.marca, n.referencia_fabricante, n.precio, n.plazo_dias, n.lote, n.envase,
         ?2, ?3, ?4
       FROM repuesto_proveedores n LEFT JOIN precios_de_compra v ON v.id = (
         SELECT max(h.id) FROM precios_de_compra h WHERE h.repuesto_id = n.repuesto_id
           AND h.proveedor_id = n.proveedor_id AND lower(h.marca) = lower(n.marca)
           AND lower(h.referencia_fabricante) = lower(n.referencia_fabricante))
       WHERE n.repuesto_id IN (SELECT value FROM json_each(?1)) AND CASE
         WHEN v.id IS NULL THEN n.precio IS NOT NULL OR n.plazo_dias IS NOT NULL
         ELSE v.precio IS NOT n.precio OR v.plazo_dias IS NOT n.plazo_dias OR v.lote <> n.lote OR v.envase <> n.envase
       END ORDER BY n.id`,
    )
    .bind(JSON.stringify(repuestos), x.desde, x.origen, x.usuario);

precios.get('/repuestos/:id/precios', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT x.id, x.proveedor_id, p.nombre AS proveedor, x.marca, x.referencia_fabricante, x.precio, x.plazo_dias,
       x.lote, x.envase, x.desde, x.origen, u.nombre AS usuario,
       round(100.0 * (x.precio - lag(x.precio) OVER w) / NULLIF(lag(x.precio) OVER w, 0), 1) AS cambio_pct
     FROM precios_de_compra x JOIN proveedores p ON p.id = x.proveedor_id LEFT JOIN usuarios u ON u.id = x.usuario_id
     WHERE x.repuesto_id = ?
     WINDOW w AS (PARTITION BY x.proveedor_id, lower(x.marca), lower(x.referencia_fabricante) ORDER BY x.id)
     ORDER BY x.desde DESC, x.id DESC LIMIT 200`,
  )
    .bind(param(c))
    .all<OpResponse<'getAlmacenRepuestosByIdPrecios'>[number]>();
  return reply<'getAlmacenRepuestosByIdPrecios'>(c, results);
});
