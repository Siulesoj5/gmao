import { type PlanVencimiento, vencido } from '../domain/vencimiento.ts';

interface PlanParaGenerar extends PlanVencimiento {
  id: number;
  activo_id: number;
  titulo: string;
  instrucciones: string;
  especialidad: string;
  horas_uso: number;
}

/**
 * Crea una orden preventiva «pendiente» por cada plan activo que ya toca y que no tiene otra orden abierta.
 * La llaman la tarea programada (cada hora) y el botón «Generar ahora» del responsable. Devuelve cuántas ha creado.
 */
export async function generarPreventivas(db: D1Database, hoy: string): Promise<number> {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.activo_id, p.titulo, p.instrucciones, p.especialidad, p.frecuencia_tipo, p.frecuencia_valor,
         p.ultima_fecha, p.ultimas_horas, a.horas_uso
       FROM planes p JOIN activos a ON a.id = p.activo_id
       WHERE p.activo = 1 AND a.estado != 'baja' AND NOT EXISTS (
         SELECT 1 FROM ordenes o WHERE o.plan_id = p.id AND o.estado NOT IN ('cerrada', 'cancelada'))`,
    )
    .all<PlanParaGenerar>();
  const toca = results.filter((p) => vencido(p, p.horas_uso, hoy));
  if (!toca.length) return 0;
  const stmts = toca.flatMap((p) => [
    db
      .prepare(
        `INSERT INTO ordenes (activo_id, plan_id, tipo, prioridad, estado, titulo, descripcion, especialidad)
         VALUES (?, ?, 'preventiva', 3, 'pendiente', ?, ?, ?)`,
      )
      .bind(p.activo_id, p.id, p.titulo, p.instrucciones, p.especialidad),
    db
      .prepare(
        "INSERT INTO ordenes_historial (orden_id, de, a, comentario) VALUES (last_insert_rowid(), NULL, 'pendiente', ?)",
      )
      .bind('Generada por el plan preventivo'),
  ]);
  await db.batch(stmts);
  return toca.length;
}
