import type { Ejecucion } from '../domain/externos.ts';

export interface Encargo {
  ejecucion: Ejecucion;
  proveedor: number | null;
  motivo: string | null;
  presupuesto: number | null;
}

/** Cambia quién hace la orden. Un gasto distinto empieza sin aprobaciones y sin rechazo. */
export function sentenciasExternalizar(
  db: D1Database,
  o: { id: number; proveedor_id: number | null; presupuesto_externo: number | null },
  e: Encargo,
  usuario: number,
): D1PreparedStatement[] {
  const mismo = e.presupuesto === o.presupuesto_externo && e.proveedor === o.proveedor_id ? 1 : 0;
  return [
    db
      .prepare(
        `UPDATE ordenes SET ejecucion = ?1, proveedor_id = ?2, motivo_externalizacion = ?3, presupuesto_externo = ?4,
           gasto_aprobado = CASE WHEN ?5 THEN gasto_aprobado END,
           gasto_aprobado_por = CASE WHEN ?5 THEN gasto_aprobado_por END,
           gasto_rechazado = CASE WHEN ?5 THEN gasto_rechazado END,
           gasto_rechazado_por = CASE WHEN ?5 THEN gasto_rechazado_por END,
           gasto_rechazo_motivo = CASE WHEN ?5 THEN gasto_rechazo_motivo END,
           presupuesto_por = CASE WHEN ?5 THEN presupuesto_por ELSE ?6 END
         WHERE id = ?7`,
      )
      .bind(
        ...[e.ejecucion, e.proveedor, e.motivo, e.presupuesto, mismo],
        ...[e.presupuesto === null ? null : usuario, o.id],
      ),
    db.prepare('DELETE FROM aprobaciones_gasto WHERE orden_id = ? AND ?').bind(o.id, mismo ? 0 : 1),
  ];
}
