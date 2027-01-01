/** Los técnicos de la organización, con lo que cuesta su hora y las horas que dan a la semana. */
export async function equipoTecnico(
  db: D1Database,
  org: number,
): Promise<{ especialidad: string; coste_hora: number; horas: number }[]> {
  const { results } = await db
    .prepare(
      `SELECT COALESCE(u.especialidad, '') AS especialidad, COALESCE(u.coste_hora, 0) AS coste_hora,
         COALESCE(u.horas_semana, 0) AS horas FROM usuarios u JOIN relaciones r ON r.usuario_id = u.id
       WHERE u.activo = 1 AND u.tecnica = 0 AND r.organizacion_id = ? AND r.estado = 'activa'
         AND (r.hasta IS NULL OR r.hasta > datetime('now')) AND r.rol = 'tecnico'`,
    )
    .bind(org)
    .all<{ especialidad: string; coste_hora: number; horas: number }>();
  return results;
}
