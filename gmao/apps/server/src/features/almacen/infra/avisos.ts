import { notificar } from '../../notificaciones/infra/notificar.ts';
import { nivelStock } from '../domain/stock-critico.ts';

/**
 * Tras una salida, si el artículo ha bajado de su stock crítico, de su stock de seguridad o ha llegado a su punto de
 * pedido, avisa a quien gestiona el almacén de esa organización. Se avisa una vez por cada reposición y nivel: la
 * clave cambia con la última entrada.
 */
export async function avisoStockBajo(db: D1Database, repuestoId: number, org: number): Promise<void> {
  const r = await db
    .prepare(
      `SELECT r.codigo, r.descripcion, r.critico, r.stock_critico, r.stock_minimo, r.punto_pedido,
         COALESCE((SELECT SUM(e.cantidad) FROM existencias e JOIN almacenes al ON al.id = e.almacen_id
           WHERE e.repuesto_id = r.id AND al.organizacion_id = ?), 0) AS total,
         COALESCE((SELECT MAX(id) FROM movimientos WHERE repuesto_id = r.id AND tipo IN ('entrada', 'ajuste')), 0) AS ultima
       FROM repuestos r WHERE r.id = ? AND r.activo = 1`,
    )
    .bind(org, repuestoId)
    .first<{
      codigo: string;
      descripcion: string;
      critico: number;
      stock_critico: number;
      stock_minimo: number;
      punto_pedido: number | null;
      total: number;
      ultima: number;
    }>();
  if (!r) return;
  const nivel = nivelStock({ ...r, disponible: r.total });
  if (nivel === 'ok') return;
  const que = {
    critico: `por debajo de su stock crítico (${r.stock_critico}): falta para una máquina crítica`,
    seguridad: `por debajo de su stock de seguridad (${r.stock_minimo}): hay que pedirlo ya`,
    pedir: 'en su punto de pedido: hay que pedirlo',
  }[nivel];
  await notificar(db, {
    para: 'almacen.gestionar',
    organizacion: org,
    tipo: 'stock',
    texto: `${r.critico ? 'Repuesto crítico' : 'Repuesto'} ${r.codigo} (${r.descripcion}) en ${r.total}, ${que}`,
    enlace: `/almacen/${repuestoId}`,
    clave: `stock:${repuestoId}:${r.ultima}:${nivel}`,
  });
}
