import type { OpResponse } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import type { Cierre } from '../domain/cierre.ts';
import type { Estado } from '../domain/estados.ts';

export type FilaOrden = OpResponse<'getOrdenes'>[number];

const COLUMNAS = `o.id, o.activo_id, a.codigo AS activo_codigo, a.nombre AS activo_nombre, o.plan_id, o.tipo,
  o.prioridad, o.estado, o.titulo, o.descripcion, o.especialidad, o.solicitante_id, s.nombre AS solicitante,
  o.asignado_id, p.nombre AS asignado, o.creada, o.inicio, o.fin, o.trabajo_realizado, o.horas_trabajo,
  o.horas_parada, o.coste_materiales, o.elemento_id, o.modo, o.mecanismo, o.causa, o.deteccion, o.horas_uso_fallo,
  o.modalidad, o.proveedor_id, pr.nombre AS proveedor, o.coste_externo, o.punto_id,
  COALESCE((SELECT SUM(-m.cantidad * m.precio) FROM movimientos m WHERE m.orden_id = o.id), 0) AS coste_repuestos`;

const DESDE = `FROM ordenes o JOIN activos a ON a.id = o.activo_id
  LEFT JOIN usuarios s ON s.id = o.solicitante_id LEFT JOIN usuarios p ON p.id = o.asignado_id
  LEFT JOIN proveedores pr ON pr.id = o.proveedor_id`;

export interface Filtro {
  estado?: string;
  tipo?: string;
  activoId?: number;
  /** Solo las que ha pedido o tiene asignadas esta persona. */
  de?: number;
}

export async function listarOrdenes(db: D1Database, f: Filtro): Promise<FilaOrden[]> {
  const where: string[] = [];
  const args: (string | number)[] = [];
  const y = (condicion: string, ...valores: (string | number)[]) => {
    where.push(condicion);
    args.push(...valores);
  };
  if (f.estado === 'abiertas') y("o.estado NOT IN ('cerrada', 'cancelada')");
  else if (f.estado) y('o.estado = ?', f.estado);
  if (f.activoId) y('o.activo_id = ?', f.activoId);
  if (f.tipo) y('o.tipo = ?', f.tipo);
  if (f.de) y('(o.solicitante_id = ? OR o.asignado_id = ?)', f.de, f.de);
  const sql = `SELECT ${COLUMNAS} ${DESDE} ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY o.prioridad, o.creada DESC LIMIT 500`;
  return (
    await db
      .prepare(sql)
      .bind(...args)
      .all<FilaOrden>()
  ).results;
}

export async function buscarOrden(db: D1Database, id: number): Promise<FilaOrden> {
  return (
    (await db.prepare(`SELECT ${COLUMNAS} ${DESDE} WHERE o.id = ?`).bind(id).first<FilaOrden>()) ??
    fail(404, 'Esa orden no existe')
  );
}

export async function historial(db: D1Database, id: number) {
  const { results } = await db
    .prepare(
      `SELECT h.de, h.a, h.comentario, h.creado, u.nombre AS usuario FROM ordenes_historial h
       LEFT JOIN usuarios u ON u.id = h.usuario_id WHERE h.orden_id = ? ORDER BY h.id`,
    )
    .bind(id)
    .all<OpResponse<'getOrdenesById'>['historial'][number]>();
  return results;
}

export const apunteHistorial = (
  db: D1Database,
  ordenId: number,
  usuarioId: number,
  de: Estado | null,
  a: Estado,
  comentario = '',
) =>
  db
    .prepare('INSERT INTO ordenes_historial (orden_id, usuario_id, de, a, comentario) VALUES (?, ?, ?, ?, ?)')
    .bind(ordenId, usuarioId, de, a, comentario);

/** La persona a la que se asigna tiene que estar activa y poder ejecutar órdenes. */
export async function comprobarAsignable(db: D1Database, id: number): Promise<void> {
  const p = await db
    .prepare(
      "SELECT 1 FROM usuarios WHERE id = ? AND activo = 1 AND rol IN ('tecnico', 'responsable', 'administrador')",
    )
    .bind(id)
    .first();
  if (!p) fail(400, 'Solo se puede asignar a técnicos o responsables activos');
}

/** Los códigos del cierre existen y el elemento es de la clase de equipo de ese activo. */
export async function comprobarCodigos(db: D1Database, activoId: number, c: Cierre): Promise<void> {
  const existe = async (tabla: string, codigo: string | null, nombre: string) => {
    if (codigo && !(await db.prepare(`SELECT 1 FROM ${tabla} WHERE codigo = ? AND activo = 1`).bind(codigo).first())) {
      fail(400, `${nombre} no existe en la codificación de averías o está dado de baja`);
    }
  };
  if (
    c.proveedor_id !== null &&
    !(await db.prepare('SELECT 1 FROM proveedores WHERE id = ?').bind(c.proveedor_id).first())
  ) {
    fail(400, 'Ese proveedor no existe');
  }
  await existe('tax_modos', c.modo, 'Ese modo de fallo');
  await existe('tax_mecanismos', c.mecanismo, 'Ese mecanismo');
  await existe('tax_causas', c.causa, 'Esa causa');
  await existe('tax_deteccion', c.deteccion, 'Ese método de detección');
  if (c.elemento_id !== null) {
    const ok = await db
      .prepare(
        `SELECT 1 FROM tax_elementos e JOIN tax_subunidades s ON s.id = e.subunidad_id
         JOIN activos a ON a.clase_id = s.clase_id WHERE e.id = ? AND a.id = ? AND e.activo = 1`,
      )
      .bind(c.elemento_id, activoId)
      .first();
    if (!ok) fail(400, 'Ese elemento no es de la clase de equipo de esta máquina');
  }
}

/** Los repuestos sacados del almacén para la orden, sumados por repuesto y almacén (lo devuelto ya está restado). */
export async function materiales(db: D1Database, ordenId: number) {
  const { results } = await db
    .prepare(
      `SELECT m.repuesto_id, r.codigo, r.descripcion, r.unidad, m.almacen_id, a.codigo AS almacen,
         round(SUM(-m.cantidad), 4) AS cantidad, round(SUM(-m.cantidad * m.precio), 2) AS coste
       FROM movimientos m JOIN repuestos r ON r.id = m.repuesto_id JOIN almacenes a ON a.id = m.almacen_id
       WHERE m.orden_id = ? GROUP BY m.repuesto_id, m.almacen_id HAVING round(SUM(-m.cantidad), 4) != 0
       ORDER BY r.codigo`,
    )
    .bind(ordenId)
    .all<OpResponse<'getOrdenesById'>['materiales'][number]>();
  return results;
}
