import { fail } from '../../../shared/errors.ts';
import { precioMedio } from '../domain/valoracion.ts';

/** Movimientos de existencias que comparten el almacén y las órdenes de trabajo. */

export type TipoMovimiento = 'entrada' | 'salida' | 'devolucion' | 'ajuste';

export interface Movimiento {
  repuesto_id: number;
  almacen_id: number;
  tipo: TipoMovimiento;
  /** Positiva si entra, negativa si sale. */
  cantidad: number;
  precio: number;
  orden_id?: number | null;
  pedido_id?: number | null;
  usuario_id: number;
  comentario?: string;
}

export interface EstadoRepuesto {
  id: number;
  precio: number;
  /** Existencias de todos los almacenes. */
  total: number;
  /** Existencias del almacén pedido. */
  enAlmacen: number;
}

export async function estadoRepuesto(db: D1Database, repuestoId: number, almacenId: number): Promise<EstadoRepuesto> {
  const r =
    (await db
      .prepare(
        `SELECT r.id, r.precio,
           COALESCE((SELECT SUM(cantidad) FROM existencias WHERE repuesto_id = r.id), 0) AS total,
           COALESCE((SELECT cantidad FROM existencias WHERE repuesto_id = r.id AND almacen_id = ?), 0) AS enAlmacen
         FROM repuestos r WHERE r.id = ?`,
      )
      .bind(almacenId, repuestoId)
      .first<EstadoRepuesto>()) ?? fail(400, 'Ese repuesto no existe');
  if (!(await db.prepare('SELECT 1 FROM almacenes WHERE id = ?').bind(almacenId).first())) {
    fail(400, 'Ese almacén no existe');
  }
  return r;
}

/** Las sentencias que apuntan un movimiento y cambian las existencias (para meterlas en un `batch`). */
export function sentenciasMovimiento(db: D1Database, m: Movimiento): D1PreparedStatement[] {
  return [
    db
      .prepare(
        `INSERT INTO movimientos (repuesto_id, almacen_id, tipo, cantidad, precio, orden_id, pedido_id, usuario_id,
           comentario) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        m.repuesto_id,
        m.almacen_id,
        m.tipo,
        m.cantidad,
        m.precio,
        m.orden_id ?? null,
        m.pedido_id ?? null,
        m.usuario_id,
        m.comentario ?? '',
      ),
    db
      .prepare(
        `INSERT INTO existencias (repuesto_id, almacen_id, cantidad) VALUES (?, ?, ?)
         ON CONFLICT (repuesto_id, almacen_id) DO UPDATE SET cantidad = round(cantidad + excluded.cantidad, 4)`,
      )
      .bind(m.repuesto_id, m.almacen_id, m.cantidad),
  ];
}

/** Una entrada (compra): suma existencias y recalcula el precio medio ponderado del repuesto. */
export function sentenciasEntrada(
  db: D1Database,
  r: EstadoRepuesto,
  m: Omit<Movimiento, 'tipo' | 'repuesto_id'>,
): D1PreparedStatement[] {
  const nuevo = precioMedio(r.total, r.precio, m.cantidad, m.precio);
  return [
    ...sentenciasMovimiento(db, { ...m, repuesto_id: r.id, tipo: 'entrada' }),
    db.prepare('UPDATE repuestos SET precio = ? WHERE id = ?').bind(nuevo, r.id),
  ];
}
