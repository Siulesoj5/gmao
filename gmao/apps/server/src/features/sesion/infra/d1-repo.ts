import { nowStamp } from '../../../shared/http.ts';
import type { PersonaSesion, SesionAbierta } from '../../../shared/user.ts';
import { VENTANA } from '../domain/limites.ts';

const COLUMNAS = `u.id, u.email, u.nombre, u.rol, u.especialidad, u.debe_cambiar_contrasena, u.ultima_conexion,
  u.organizacion_id, u.tecnica`;

/** La cuenta vale: activa (ni suspendida, ni bloqueada, ni de baja) y sin caducar. `?` es el momento actual (UTC). */
const CUENTA_VALIDA =
  "u.activo = 1 AND u.estado_cuenta = 'activa' AND (u.vigente_hasta IS NULL OR u.vigente_hasta > ?)";

/** La persona acaba de poner su contraseña: la sesión nace verificada, aunque pueda faltar el segundo factor. */
export function guardarSesion(db: D1Database, tokenHash: string, usuarioId: number, caduca: Date, ahora: string) {
  return db
    .prepare(
      'INSERT INTO sesiones (token_hash, usuario_id, caduca, verificada, ultima_actividad) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(tokenHash, usuarioId, caduca.toISOString(), ahora, ahora)
    .run();
}

export function apuntarActividad(db: D1Database, tokenHash: string, momento: string) {
  return db.prepare('UPDATE sesiones SET ultima_actividad = ? WHERE token_hash = ?').bind(momento, tokenHash).run();
}

export function borrarSesion(db: D1Database, tokenHash: string) {
  return db.prepare('DELETE FROM sesiones WHERE token_hash = ?').bind(tokenHash).run();
}

/**
 * La persona de una sesión abierta, si la sesión no ha caducado y la cuenta sigue valiendo. Una cuenta que caduca
 * (personal externo) deja de entrar en ese momento, aunque la sesión siga abierta. Las cuentas técnicas no tienen
 * sesiones: entran con su credencial (ver `personaDeCredencial`).
 */
export function personaDeSesion(
  db: D1Database,
  tokenHash: string,
  ahora: Date,
): Promise<(PersonaSesion & SesionAbierta) | null> {
  return db
    .prepare(
      `SELECT ${COLUMNAS}, s.token_hash, s.segundo_factor, s.verificada, s.ultima_actividad,
         f.confirmado IS NOT NULL AS factor_configurado
       FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id LEFT JOIN segundo_factor f ON f.usuario_id = u.id
       WHERE s.token_hash = ? AND s.caduca > ? AND u.tecnica = 0 AND ${CUENTA_VALIDA}`,
    )
    .bind(tokenHash, ahora.toISOString(), nowStamp(ahora))
    .first<PersonaSesion & SesionAbierta>();
}

/** La cuenta técnica de una credencial no revocada, si la cuenta sigue valiendo. */
export function personaDeCredencial(db: D1Database, tokenHash: string, ahora: Date): Promise<PersonaSesion | null> {
  return db
    .prepare(
      `SELECT ${COLUMNAS} FROM credenciales_tecnicas k JOIN usuarios u ON u.id = k.usuario_id
       WHERE k.token_hash = ? AND k.revocada IS NULL AND u.tecnica = 1 AND ${CUENTA_VALIDA}`,
    )
    .bind(tokenHash, nowStamp(ahora))
    .first<PersonaSesion>();
}

export function personaActiva(db: D1Database, id: number): Promise<PersonaSesion | null> {
  return db
    .prepare(`SELECT ${COLUMNAS} FROM usuarios u WHERE u.id = ? AND ${CUENTA_VALIDA}`)
    .bind(id, nowStamp())
    .first<PersonaSesion>();
}

/** Quien puede entrar con email y contraseña: una cuenta personal que vale. */
export function candidataParaEntrar(db: D1Database, email: string) {
  return db
    .prepare(
      `SELECT u.id, u.email, u.nombre, u.password_hash, u.password_salt, u.organizacion_id FROM usuarios u
       WHERE lower(u.email) = ? AND u.tecnica = 0 AND ${CUENTA_VALIDA}`,
    )
    .bind(email, nowStamp())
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
