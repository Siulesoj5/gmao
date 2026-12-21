import type { PersonaSesion } from '../../../shared/user.ts';
import { VENTANA } from '../domain/limites.ts';

const COLUMNAS =
  'u.id, u.email, u.nombre, u.rol, u.especialidad, u.debe_cambiar_contrasena, u.ultima_conexion, u.organizacion_id';

export function guardarSesion(db: D1Database, tokenHash: string, usuarioId: number, caduca: Date) {
  return db
    .prepare('INSERT INTO sesiones (token_hash, usuario_id, caduca) VALUES (?, ?, ?)')
    .bind(tokenHash, usuarioId, caduca.toISOString())
    .run();
}

export function borrarSesion(db: D1Database, tokenHash: string) {
  return db.prepare('DELETE FROM sesiones WHERE token_hash = ?').bind(tokenHash).run();
}

/** La persona de una sesión abierta, si la sesión no ha caducado y la persona sigue activa. */
export function personaDeSesion(db: D1Database, tokenHash: string, ahora: Date): Promise<PersonaSesion | null> {
  return db
    .prepare(
      `SELECT ${COLUMNAS} FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
       WHERE s.token_hash = ? AND s.caduca > ? AND u.activo = 1`,
    )
    .bind(tokenHash, ahora.toISOString())
    .first<PersonaSesion>();
}

export function personaActiva(db: D1Database, id: number): Promise<PersonaSesion | null> {
  return db
    .prepare(`SELECT ${COLUMNAS} FROM usuarios u WHERE u.id = ? AND u.activo = 1`)
    .bind(id)
    .first<PersonaSesion>();
}

export function candidataParaEntrar(db: D1Database, email: string) {
  return db
    .prepare(
      `SELECT id, email, nombre, password_hash, password_salt, organizacion_id FROM usuarios
       WHERE lower(email) = ? AND activo = 1`,
    )
    .bind(email)
    .first<{
      id: number;
      email: string;
      nombre: string;
      password_hash: string;
      password_salt: string;
      organizacion_id: number;
    }>();
}

export function apuntarConexion(db: D1Database, usuarioId: number, momento: string) {
  return db.prepare('UPDATE usuarios SET ultima_conexion = ? WHERE id = ?').bind(momento, usuarioId).run();
}

/** Intentos fallidos recientes para el email y para la conexión. */
export async function contarFallos(
  db: D1Database,
  claveEmail: string,
  claveConexion: string,
): Promise<[number, number]> {
  const q = "SELECT COUNT(*) AS n FROM intentos_fallidos WHERE clave = ? AND creado > datetime('now', ?)";
  const [porEmail, porConexion] = await db.batch<{ n: number }>([
    db.prepare(q).bind(claveEmail, VENTANA),
    db.prepare(q).bind(claveConexion, VENTANA),
  ]);
  return [porEmail?.results[0]?.n ?? 0, porConexion?.results[0]?.n ?? 0];
}

/** Apunta un intento fallido y, de paso, borra los de hace más de un día. */
export async function apuntarFallo(db: D1Database, claveEmail: string, claveConexion: string): Promise<void> {
  await db.batch([
    db.prepare('INSERT INTO intentos_fallidos (clave) VALUES (?), (?)').bind(claveEmail, claveConexion),
    db.prepare("DELETE FROM intentos_fallidos WHERE creado < datetime('now', '-1 day')"),
  ]);
}

export function borrarFallos(db: D1Database, claveEmail: string) {
  return db.prepare('DELETE FROM intentos_fallidos WHERE clave = ?').bind(claveEmail).run();
}
