/**
 * Registro de auditoría: lo que hacen los administradores (estados, módulos, permisos, copias a entornos de prueba)
 * y todo lo que mira el soporte. Se guarda en la misma tanda de sentencias que el cambio, para que no se pierda.
 */
export interface Apunte {
  organizacion_id: number | null;
  usuario_id: number | null;
  accion: string;
  detalle?: string;
}

export const sentenciaAuditoria = (db: D1Database, a: Apunte): D1PreparedStatement =>
  db
    .prepare('INSERT INTO auditoria (organizacion_id, usuario_id, accion, detalle) VALUES (?, ?, ?, ?)')
    .bind(a.organizacion_id, a.usuario_id, a.accion.slice(0, 60), (a.detalle ?? '').slice(0, 500));
