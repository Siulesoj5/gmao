import { fail } from '../../../shared/errors.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import type { Control, EntradaLote } from '../domain/lotes.ts';
import { precioMedio } from '../domain/valoracion.ts';
import { lotesCuadran } from './lotes.ts';

/** Movimientos de existencias que comparten el almacén y las órdenes de trabajo. */

export type TipoMovimiento =
  'entrada' | 'salida' | 'devolucion' | 'devolucion_proveedor' | 'ajuste' | 'traslado' | 'prestamo';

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
  /** El lote del que sale o al que vuelve. */
  lote_id?: number | null;
  /** En una entrada, cuánto entra de cada lote: suman `cantidad`. */
  lotes?: EntradaLote[];
  /** El permiso con el que sale lo que es de otra empresa (`permisoDeUso`). */
  permiso_id?: number | null;
  /** La autorización con la que sale lo protegido, y cuánto era de ello (`permisosDeSalida`). */
  autorizacion_id?: number | null;
  protegida?: number | null;
}

export interface EstadoRepuesto {
  id: number;
  precio: number;
  /** Existencias de todos los almacenes. */
  total: number;
  /** Existencias del almacén pedido. */
  enAlmacen: number;
  control: Control;
  /** De lo que hay en ese almacén, lo que se sabe de qué lote es. */
  enLotes: number;
}

/** Uno que se juntó con otro ya no se mueve ni se vuelve a usar: se dice cuál es ahora. */
export async function sinJuntar(db: D1Database, ...repuestos: readonly number[]): Promise<void> {
  const f = await db
    .prepare(
      `SELECT q.codigo AS quita, r.codigo AS queda FROM json_each(?) j JOIN repuesto_fusiones f ON f.quita_id = j.value
         JOIN repuestos q ON q.id = f.quita_id JOIN repuestos r ON r.id = f.queda_id LIMIT 1`,
    )
    .bind(JSON.stringify(repuestos))
    .first<{ quita: string; queda: string }>();
  if (f) fail(409, `${f.quita} se juntó con ${f.queda}: usa ${f.queda}`);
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
         COALESCE((SELECT cantidad FROM existencias WHERE repuesto_id = r.id AND almacen_id = ?1), 0) AS enAlmacen, r.control,
         CASE WHEN r.control = 'no' THEN 0 ELSE COALESCE((SELECT SUM(cantidad) FROM movimientos
           WHERE repuesto_id = r.id AND almacen_id = ?1 AND lote_id IS NOT NULL), 0) END AS enLotes
       FROM repuestos r WHERE r.id IN (SELECT value FROM json_each(?2))`,
    )
    .bind(almacenId, JSON.stringify(repuestos))
    .all<EstadoRepuesto>();
  if (!results.length) fail(400, 'Ese repuesto no existe');
  await sinJuntar(db, ...repuestos);
  if (
    !(await db.prepare('SELECT 1 FROM almacenes WHERE id = ? AND organizacion_id = ?').bind(almacenId, org).first())
  ) {
    fail(400, 'Ese almacén no existe');
  }
  return new Map(results.map((r) => [r.id, r]));
}

/** Las sentencias que apuntan un movimiento y cambian las existencias (para meterlas en un `batch`). */
export function sentenciasMovimiento(db: D1Database, m: Movimiento): D1PreparedStatement[] {
  if (m.lotes?.length) return sentenciasLotes(db, m, m.lotes);
  return [
    db
      .prepare(
        `INSERT INTO movimientos (repuesto_id, almacen_id, tipo, cantidad, precio, orden_id, pedido_id, usuario_id,
           comentario, corrige_id, lote_id, autorizacion_id, protegida, permiso_id)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?13, ?14, COALESCE(?12, CASE WHEN ?4 > 0 AND ?3 IN ('devolucion', 'prestamo')
           THEN (SELECT permiso_id FROM movimientos WHERE repuesto_id = ?1 AND almacen_id = ?2 AND orden_id IS ?6
             AND permiso_id IS NOT NULL AND cantidad < 0 ORDER BY id DESC LIMIT 1) END))`,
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
        m.lote_id ?? null,
        m.permiso_id ?? null,
        m.autorizacion_id ?? null,
        m.protegida ?? null,
      ),
    sumar(db, m),
    ...(m.cantidad < 0 ? [lotesCuadran(db, m.repuesto_id, m.almacen_id)] : []),
  ];
}

const sumar = (db: D1Database, m: Movimiento) =>
  db
    .prepare(
      `INSERT INTO existencias (repuesto_id, almacen_id, cantidad) VALUES (?, ?, ?)
       ON CONFLICT (repuesto_id, almacen_id) DO UPDATE SET cantidad = round(cantidad + excluded.cantidad, 4)`,
    )
    .bind(m.repuesto_id, m.almacen_id, m.cantidad);

/** Una entrada por lotes: un movimiento por lote. Son siempre las mismas sentencias, sean los que sean. */
function sentenciasLotes(db: D1Database, m: Movimiento, lotes: EntradaLote[]): D1PreparedStatement[] {
  const datos = JSON.stringify(lotes);
  const org = '(SELECT organizacion_id FROM almacenes WHERE id = ?2)';
  return [
    db
      .prepare(
        `INSERT INTO lotes (organizacion_id, repuesto_id, codigo, caduca, certificado)
         SELECT ${org}, ?1, j.value ->> 'codigo', j.value ->> 'caduca', j.value ->> 'certificado'
         FROM json_each(?3) j WHERE true
         ON CONFLICT (organizacion_id, repuesto_id, codigo) DO UPDATE SET caduca = COALESCE(caduca, excluded.caduca),
           certificado = CASE WHEN certificado = '' THEN excluded.certificado ELSE certificado END`,
      )
      .bind(m.repuesto_id, m.almacen_id, datos),
    db
      .prepare(
        `INSERT INTO movimientos (repuesto_id, almacen_id, tipo, cantidad, precio, pedido_id, usuario_id, comentario,
           lote_id)
         SELECT ?1, ?2, ?4, j.value ->> 'cantidad', ?5, ?6, ?7, ?8, x.id FROM json_each(?3) j
           JOIN lotes x ON x.organizacion_id = ${org} AND x.repuesto_id = ?1 AND x.codigo = j.value ->> 'codigo'`,
      )
      .bind(
        ...[m.repuesto_id, m.almacen_id, datos, m.tipo, m.precio, m.pedido_id ?? null, m.usuario_id],
        m.comentario ?? '',
      ),
    sumar(db, m),
    // La misma pieza no entra dos veces.
    exigir(
      db,
      `(SELECT control FROM repuestos WHERE id = ?1) <> 'serie' OR NOT EXISTS (SELECT 1 FROM movimientos
         WHERE repuesto_id = ?1 AND lote_id IS NOT NULL GROUP BY lote_id HAVING SUM(cantidad) > 1.0001)`,
      m.repuesto_id,
    ),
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

/** Lo que hay y lo que tienen reservado (y aún no han sacado) las órdenes abiertas de una organización. SQL fijo. */
export const enOrganizacion = (rep: string, org: string) => `COALESCE((SELECT SUM(e.cantidad) FROM existencias e
  JOIN almacenes al ON al.id = e.almacen_id WHERE e.repuesto_id = ${rep} AND al.organizacion_id = ${org}), 0)`;
export const reservado = (rep: string, org: string, salvo = '0') => `COALESCE((
  SELECT SUM(MAX(0, x.cantidad - COALESCE((SELECT SUM(-m.cantidad) FROM movimientos m
    WHERE m.orden_id = x.orden_id AND m.repuesto_id = x.repuesto_id), 0)))
  FROM orden_reservas x JOIN ordenes o ON o.id = x.orden_id JOIN activos ao ON ao.id = o.activo_id
  WHERE x.repuesto_id = ${rep} AND ao.organizacion_id = ${org} AND x.orden_id <> ${salvo}
    AND o.estado IN ('pendiente', 'asignada', 'en_curso', 'en_espera')), 0)`;
/** ¿Quitar `falta` unidades deja alguna orden sin lo que tiene reservado? */
export const dejaSinReservas = (rep: string, org: string, falta: string) =>
  `(${reservado(rep, org)} > 0 AND ${enOrganizacion(rep, org)} - ${falta} < ${reservado(rep, org)} - 0.0001)`;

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
      `SELECT ${enOrganizacion('r.id', '?1')} - ${reservado('r.id', '?1', '?2')} AS disponible
       FROM repuestos r WHERE r.id = ?3 AND r.activo = 1`,
    )
    .bind(org, salvoOrden, repuestoId)
    .first<{ disponible: number }>();
  if (!r) fail(400, 'Ese repuesto no existe o está dado de baja');
  return Math.round(r.disponible * 10_000) / 10_000;
}
