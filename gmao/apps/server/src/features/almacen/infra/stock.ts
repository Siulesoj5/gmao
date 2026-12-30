import { fail } from '../../../shared/errors.ts';
import { precioMedio } from '../domain/valoracion.ts';

/** Movimientos de existencias que comparten el almacén y las órdenes de trabajo. */

export type TipoMovimiento = 'entrada' | 'salida' | 'devolucion' | 'devolucion_proveedor' | 'ajuste' | 'traslado';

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
  /** El movimiento que este deja sin efecto. */
  corrige_id?: number;
}

export interface EstadoRepuesto {
  id: number;
  precio: number;
  /** Existencias de todos los almacenes. */
  total: number;
  /** Existencias del almacén pedido. */
  enAlmacen: number;
}

/** El repuesto y sus existencias, comprobando que el almacén es de la organización en la que se trabaja. */
export async function estadoRepuesto(
  db: D1Database,
  repuestoId: number,
  almacenId: number,
  org: number,
): Promise<EstadoRepuesto> {
  return (
    (await estadosRepuestos(db, [repuestoId], almacenId, org)).get(repuestoId) ?? fail(400, 'Ese repuesto no existe')
  );
}

/** Lo mismo para varios repuestos, en dos consultas sean los que sean. */
export async function estadosRepuestos(
  db: D1Database,
  repuestos: readonly number[],
  almacenId: number,
  org: number,
): Promise<Map<number, EstadoRepuesto>> {
  const { results } = await db
    .prepare(
      `SELECT r.id, r.precio,
         COALESCE((SELECT SUM(cantidad) FROM existencias WHERE repuesto_id = r.id), 0) AS total,
         COALESCE((SELECT cantidad FROM existencias WHERE repuesto_id = r.id AND almacen_id = ?), 0) AS enAlmacen
       FROM repuestos r WHERE r.id IN (SELECT value FROM json_each(?))`,
    )
    .bind(almacenId, JSON.stringify(repuestos))
    .all<EstadoRepuesto>();
  if (!results.length) fail(400, 'Ese repuesto no existe');
  if (
    !(await db.prepare('SELECT 1 FROM almacenes WHERE id = ? AND organizacion_id = ?').bind(almacenId, org).first())
  ) {
    fail(400, 'Ese almacén no existe');
  }
  return new Map(results.map((r) => [r.id, r]));
}

/** Las sentencias que apuntan un movimiento y cambian las existencias (para meterlas en un `batch`). */
export function sentenciasMovimiento(db: D1Database, m: Movimiento): D1PreparedStatement[] {
  return [
    db
      .prepare(
        `INSERT INTO movimientos (repuesto_id, almacen_id, tipo, cantidad, precio, orden_id, pedido_id, usuario_id,
           comentario, corrige_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        m.corrige_id ?? null,
      ),
    db
      .prepare(
        `INSERT INTO existencias (repuesto_id, almacen_id, cantidad) VALUES (?, ?, ?)
         ON CONFLICT (repuesto_id, almacen_id) DO UPDATE SET cantidad = round(cantidad + excluded.cantidad, 4)`,
      )
      .bind(m.repuesto_id, m.almacen_id, m.cantidad),
  ];
}

/**
 * Una entrada (compra): suma existencias y recalcula el precio medio ponderado del repuesto. El precio es del
 * catálogo común a toda la instalación, así que en un entorno de prueba (`entornoPrueba`) no se toca: lo que se
 * ensaya en una copia no puede cambiar los datos reales.
 */
export function sentenciasEntrada(
  db: D1Database,
  r: EstadoRepuesto,
  m: Omit<Movimiento, 'tipo' | 'repuesto_id'>,
  entornoPrueba = false,
): D1PreparedStatement[] {
  const movimiento = sentenciasMovimiento(db, { ...m, repuesto_id: r.id, tipo: 'entrada' });
  if (entornoPrueba) return movimiento;
  const nuevo = precioMedio(r.total, r.precio, m.cantidad, m.precio);
  return [...movimiento, db.prepare('UPDATE repuestos SET precio = ? WHERE id = ?').bind(nuevo, r.id)];
}

/**
 * Lo disponible de un repuesto en la organización: sus existencias en los almacenes de la organización menos lo
 * reservado (y aún no sacado) para sus órdenes abiertas. `salvoOrden` no cuenta lo que ya tiene reservado esa orden.
 */
export async function disponibleEnOrganizacion(
  db: D1Database,
  repuestoId: number,
  org: number,
  salvoOrden = 0,
): Promise<number> {
  const r = await db
    .prepare(
      `SELECT
         COALESCE((SELECT SUM(e.cantidad) FROM existencias e JOIN almacenes al ON al.id = e.almacen_id
           WHERE e.repuesto_id = r.id AND al.organizacion_id = ?1), 0)
         - COALESCE((SELECT SUM(MAX(0, x.cantidad - COALESCE((SELECT SUM(-m.cantidad) FROM movimientos m
             WHERE m.orden_id = x.orden_id AND m.repuesto_id = x.repuesto_id), 0)))
           FROM orden_reservas x JOIN ordenes o ON o.id = x.orden_id JOIN activos ao ON ao.id = o.activo_id
           WHERE x.repuesto_id = r.id AND ao.organizacion_id = ?1 AND x.orden_id <> ?2
             AND o.estado IN ('pendiente', 'asignada', 'en_curso', 'en_espera')), 0) AS disponible
       FROM repuestos r WHERE r.id = ?3 AND r.activo = 1`,
    )
    .bind(org, salvoOrden, repuestoId)
    .first<{ disponible: number }>();
  if (!r) fail(400, 'Ese repuesto no existe o está dado de baja');
  return Math.round(r.disponible * 10_000) / 10_000;
}
