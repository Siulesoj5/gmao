/** Las personas a las que se les puede poner trabajo en la organización, primero los técnicos. */
export async function personasDelPlan(db: D1Database, org: number) {
  const { results } = await db
    .prepare(
      `SELECT u.id, u.nombre, u.especialidad, u.horas_semana FROM usuarios u JOIN relaciones r ON r.usuario_id = u.id
       WHERE u.activo = 1 AND u.tecnica = 0 AND r.organizacion_id = ? AND r.estado = 'activa'
         AND (r.hasta IS NULL OR r.hasta > datetime('now')) AND r.rol IN ('tecnico', 'responsable', 'administrador')
       ORDER BY r.rol = 'tecnico' DESC, u.nombre`,
    )
    .bind(org)
    .all<{ id: number; nombre: string; especialidad: string; horas_semana: number }>();
  return results;
}
