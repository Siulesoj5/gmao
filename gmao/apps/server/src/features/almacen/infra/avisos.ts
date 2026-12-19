import { notificar } from '../../notificaciones/infra/notificar.ts';

/**
 * Tras una salida, si el repuesto ha llegado a su punto de pedido (o a su stock mínimo si no lo tiene), avisa a quien
 * gestiona el almacén. Se avisa una vez por cada reposición: la clave cambia con la última entrada.
 */
export async function avisoStockBajo(db: D1Database, repuestoId: number): Promise<void> {
  const r = await db
    .prepare(
      `SELECT r.codigo, r.descripcion, r.critico, COALESCE(r.punto_pedido, r.stock_minimo) AS punto,
         COALESCE((SELECT SUM(cantidad) FROM existencias WHERE repuesto_id = r.id), 0) AS total,
         COALESCE((SELECT MAX(id) FROM movimientos WHERE repuesto_id = r.id AND tipo IN ('entrada', 'ajuste')), 0) AS ultima
       FROM repuestos r WHERE r.id = ? AND r.activo = 1`,
    )
    .bind(repuestoId)
    .first<{ codigo: string; descripcion: string; critico: number; punto: number; total: number; ultima: number }>();
  if (!r || r.punto <= 0 || r.total > r.punto) return;
  await notificar(db, {
    para: 'almacen.gestionar',
    tipo: 'stock',
    texto: `${r.critico ? 'Repuesto crítico' : 'Repuesto'} ${r.codigo} (${r.descripcion}) en ${r.total}: hay que pedirlo`,
    enlace: `/almacen/${repuestoId}`,
    clave: `stock:${repuestoId}:${r.ultima}`,
  });
}
