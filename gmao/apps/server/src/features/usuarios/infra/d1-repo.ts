import { hashPassword } from '../../../shared/crypto.ts';
import { fail } from '../../../shared/errors.ts';
import type { Especialidad, Rol } from '../domain/roles.ts';

export interface PersonaNueva {
  /** La organización a la que pertenece (por defecto, la 1). */
  organizacion_id?: number;
  nombre: string;
  email: string;
  password: string;
  rol: Rol;
  especialidad: Especialidad | '';
  /** La contraseña la pone quien da de alta: la persona tendrá que cambiarla al entrar. */
  contrasenaTemporal: boolean;
  telefono?: string;
  puesto?: string;
  coste_hora?: number | null;
  horas_semana?: number;
  notas?: string;
}

export interface FilaPersona {
  id: number;
  nombre: string;
  email: string;
  rol: Rol;
  especialidad: Especialidad | '';
  activo: 0 | 1;
  ultima_conexion: string | null;
  telefono: string;
  puesto: string;
  coste_hora: number | null;
  horas_semana: number;
  notas: string;
  organizacion_id: number;
}

const COLUMNAS_PERSONA = `id, nombre, email, rol, especialidad, activo, ultima_conexion, telefono, puesto, coste_hora,
  horas_semana, notas, organizacion_id`;

export const contarPersonas = async (db: D1Database): Promise<number> =>
  (await db.prepare('SELECT COUNT(*) AS n FROM usuarios').first<{ n: number }>())?.n ?? 0;

export async function crearPersona(db: D1Database, p: PersonaNueva): Promise<number> {
  if (await db.prepare('SELECT 1 FROM usuarios WHERE lower(email) = ?').bind(p.email).first()) {
    fail(409, 'Ya hay una persona con ese email');
  }
  const { hash, salt } = await hashPassword(p.password);
  const fila = await db
    .prepare(
      `INSERT INTO usuarios (nombre, email, password_hash, password_salt, rol, especialidad, debe_cambiar_contrasena,
         telefono, puesto, coste_hora, horas_semana, notas, organizacion_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    )
    .bind(
      p.nombre,
      p.email,
      hash,
      salt,
      p.rol,
      p.especialidad,
      p.contrasenaTemporal ? 1 : 0,
      p.telefono ?? '',
      p.puesto ?? '',
      p.coste_hora ?? null,
      p.horas_semana ?? 40,
      p.notas ?? '',
      p.organizacion_id ?? 1,
    )
    .first<{ id: number }>();
  return fila!.id;
}

/** Las personas de una organización. */
export async function listarPersonas(db: D1Database, org: number): Promise<FilaPersona[]> {
  const { results } = await db
    .prepare(`SELECT ${COLUMNAS_PERSONA} FROM usuarios WHERE organizacion_id = ? ORDER BY nombre`)
    .bind(org)
    .all<FilaPersona>();
  return results;
}

/** Una persona de la organización (las de otras, como si no existieran). */
export const buscarPersona = (db: D1Database, id: number, org: number) =>
  db
    .prepare(`SELECT ${COLUMNAS_PERSONA} FROM usuarios WHERE id = ? AND organizacion_id = ?`)
    .bind(id, org)
    .first<FilaPersona>();

/** Cambia solo las columnas que llegan. Si se desactiva a alguien, se cierran sus sesiones. */
export async function actualizarPersona(db: D1Database, id: number, cols: Record<string, string | number | null>) {
  const claves = Object.keys(cols);
  if (!claves.length) return;
  const stmts = [
    db
      .prepare(`UPDATE usuarios SET ${claves.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`)
      .bind(...Object.values(cols), id),
  ];
  if (cols.activo === 0) stmts.push(db.prepare('DELETE FROM sesiones WHERE usuario_id = ?').bind(id));
  await db.batch(stmts);
}

export async function cambiarContrasena(db: D1Database, id: number, password: string): Promise<void> {
  const { hash, salt } = await hashPassword(password);
  await db
    .prepare('UPDATE usuarios SET password_hash = ?, password_salt = ?, debe_cambiar_contrasena = 0 WHERE id = ?')
    .bind(hash, salt, id)
    .run();
}

/**
 * El administrador pone una contraseña temporal (por ejemplo, si alguien la ha olvidado): la persona tendrá que
 * cambiarla al entrar, y se cierran sus sesiones abiertas.
 */
export async function ponerContrasenaTemporal(db: D1Database, id: number, password: string): Promise<void> {
  const { hash, salt } = await hashPassword(password);
  await db.batch([
    db
      .prepare('UPDATE usuarios SET password_hash = ?, password_salt = ?, debe_cambiar_contrasena = 1 WHERE id = ?')
      .bind(hash, salt, id),
    db.prepare('DELETE FROM sesiones WHERE usuario_id = ?').bind(id),
  ]);
}

export const datosContrasena = (db: D1Database, id: number) =>
  db
    .prepare('SELECT password_hash, password_salt FROM usuarios WHERE id = ?')
    .bind(id)
    .first<{ password_hash: string; password_salt: string }>();

/** Quien puede recibir órdenes (técnicos, responsables y administradores activos), para el desplegable de asignar. */
export function listarAsignables(db: D1Database, org: number) {
  return db
    .prepare(
      `SELECT u.id, u.nombre, u.rol, u.especialidad, u.horas_semana,
         (SELECT COUNT(*) FROM ordenes o WHERE o.asignado_id = u.id
            AND o.estado IN ('asignada', 'en_curso', 'en_espera')) AS ordenes_abiertas,
         (SELECT COALESCE(SUM(o.horas_estimadas), 0) FROM ordenes o WHERE o.asignado_id = u.id
            AND o.estado IN ('asignada', 'en_curso', 'en_espera')) AS horas_pendientes
       FROM usuarios u WHERE u.activo = 1 AND u.organizacion_id = ?
         AND u.rol IN ('tecnico', 'responsable', 'administrador')
       ORDER BY u.rol = 'tecnico' DESC, u.nombre`,
    )
    .bind(org)
    .all<{
      id: number;
      nombre: string;
      rol: Rol;
      especialidad: Especialidad | '';
      horas_semana: number;
      ordenes_abiertas: number;
      horas_pendientes: number;
    }>()
    .then((r) => r.results);
}
