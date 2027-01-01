import { nowStamp } from '../../../shared/http.ts';
import { sentenciasTarifa } from '../../costes/infra/tarifas-persona.ts';
import { hashPassword } from '../../../shared/crypto.ts';
import { fail } from '../../../shared/errors.ts';
import type { EstadoCuenta } from '../../identidad/domain/reglas.ts';
import type { Especialidad, Rol } from '../domain/roles.ts';

export interface PersonaNueva {
  /** La organización de su relación principal (por defecto, la 1). */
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
  tipologia?: string;
  vigente_hasta?: string | null;
  responsable_id?: number | null;
  tecnica?: boolean;
  finalidad?: string;
}

/**
 * Una persona tal como se ve desde una organización: su identidad y su cuenta (comunes) y su relación con esa
 * organización (rol, vigencia y ficha profesional, propios de cada una).
 */
export interface FilaPersona {
  id: number;
  nombre: string;
  email: string;
  /** El rol en esta organización. */
  rol: Rol;
  /** Su rol propio aquí, si tiene uno (ADR 0030). */
  rol_propio_id: number | null;
  /** 1 si todavía no se le ha dado una contraseña: no puede entrar (ADR 0179). */
  sin_contrasena: 0 | 1;
  especialidad: Especialidad | '';
  activo: 0 | 1;
  ultima_conexion: string | null;
  telefono: string;
  puesto: string;
  coste_hora: number | null;
  horas_semana: number;
  notas: string;
  /** La organización de su relación principal. */
  organizacion_id: number;
  tipologia: string;
  estado_cuenta: EstadoCuenta;
  vigente_hasta: string | null;
  responsable_id: number | null;
  tecnica: 0 | 1;
  finalidad: string;
  email_contacto: string;
  funciones: string;
  relacion_hasta: string | null;
  relacion_estado: 'activa' | 'baja';
  /** 1 si esta es su organización principal (la de su cuenta). */
  principal: 0 | 1;
}

const COLUMNAS_PERSONA = `u.id, u.nombre, u.email, r.rol, u.especialidad, u.activo, u.ultima_conexion, r.telefono,
  r.puesto, u.coste_hora, u.horas_semana, r.notas, u.organizacion_id, u.tipologia, u.estado_cuenta, u.vigente_hasta,
  u.responsable_id, u.tecnica, u.finalidad, r.email_contacto, r.funciones, r.hasta AS relacion_hasta,
  r.estado AS relacion_estado, (u.organizacion_id = r.organizacion_id) AS principal, r.rol_propio_id,
  (u.password_hash = '' AND u.tecnica = 0) AS sin_contrasena`;

export const contarPersonas = async (db: D1Database): Promise<number> =>
  (await db.prepare('SELECT COUNT(*) AS n FROM usuarios').first<{ n: number }>())?.n ?? 0;

/** La primera tarifa de una persona vale también para las horas de días anteriores. */
const SIEMPRE = '2000-01-01';

/** Da de alta la persona y su cuenta; la relación principal la crea la base de datos (ver la migración 0015). */
export async function crearPersona(db: D1Database, p: PersonaNueva): Promise<number> {
  if (await db.prepare('SELECT 1 FROM usuarios WHERE lower(email) = ?').bind(p.email).first()) {
    fail(409, 'Ya hay una persona con ese email');
  }
  const { hash, salt } = await hashPassword(p.password);
  const fila = await db
    .prepare(
      `INSERT INTO usuarios (nombre, email, password_hash, password_salt, rol, especialidad, debe_cambiar_contrasena,
         telefono, puesto, coste_hora, horas_semana, notas, organizacion_id, tipologia, vigente_hasta, responsable_id,
         tecnica, finalidad)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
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
      p.tipologia ?? 'interno',
      p.vigente_hasta ?? null,
      p.responsable_id ?? null,
      p.tecnica ? 1 : 0,
      p.finalidad ?? '',
    )
    .first<{ id: number }>();
  if (p.coste_hora !== undefined && p.coste_hora !== null)
    await db.batch(sentenciasTarifa(db, fila!.id, { desde: SIEMPRE, coste_hora: p.coste_hora }, null));
  return fila!.id;
}

/**
 * Las personas que tienen o han tenido relación con una organización, con la ficha de esa organización. Las de baja
 * siguen saliendo (su historial las nombra), marcadas.
 */
export async function listarPersonas(db: D1Database, org: number): Promise<FilaPersona[]> {
  const { results } = await db
    .prepare(
      `SELECT ${COLUMNAS_PERSONA} FROM relaciones r JOIN usuarios u ON u.id = r.usuario_id
       WHERE r.organizacion_id = ? ORDER BY r.estado = 'baja', u.nombre`,
    )
    .bind(org)
    .all<FilaPersona>();
  return results;
}

/** Una persona con relación activa con la organización (las demás, como si no existieran). */
export const buscarPersona = (db: D1Database, id: number, org: number) =>
  db
    .prepare(
      `SELECT ${COLUMNAS_PERSONA} FROM relaciones r JOIN usuarios u ON u.id = r.usuario_id
       WHERE u.id = ? AND r.organizacion_id = ? AND r.estado = 'activa'`,
    )
    .bind(id, org)
    .first<FilaPersona>();

/** ¿Tiene la persona relación activa con alguna de estas organizaciones? */
export async function relacionadaCon(db: D1Database, id: number, orgs: readonly number[]): Promise<boolean> {
  if (!orgs.length) return false;
  const fila = await db
    .prepare(
      `SELECT 1 FROM relaciones WHERE usuario_id = ? AND estado = 'activa'
         AND organizacion_id IN (${orgs.map((o) => Math.trunc(o) || 0).join(', ')})`,
    )
    .bind(id)
    .first();
  return fila !== null;
}

/** Columnas de la persona y de su cuenta, comunes a todas sus organizaciones. */
export const COLUMNAS_CUENTA = [
  'nombre',
  'email',
  'rol',
  'especialidad',
  'activo',
  'estado_cuenta',
  'coste_hora',
  'horas_semana',
  'organizacion_id',
  'tipologia',
  'vigente_hasta',
  'responsable_id',
] as const;
/** Columnas de la relación con una organización (la ficha profesional de allí). */
export const COLUMNAS_RELACION = [
  'rol',
  'rol_propio_id',
  'puesto',
  'telefono',
  'email_contacto',
  'funciones',
  'notas',
  'hasta',
] as const;

/**
 * Cambia solo las columnas que llegan: las de la cuenta en `usuarios` y las de la relación con `org` en `relaciones`.
 * Si se desactiva a alguien, se cierran sus sesiones.
 */
export async function actualizarPersona(
  db: D1Database,
  id: number,
  cols: Partial<Record<(typeof COLUMNAS_CUENTA)[number], string | number | null>>,
  relacion: {
    org: number;
    cols: Partial<Record<(typeof COLUMNAS_RELACION)[number], string | number | null>>;
  } | null = null,
  quien: number | null = null,
) {
  const stmts: D1PreparedStatement[] = [];
  // El cambio vale desde hoy: las horas de antes siguen costando lo que costaban.
  if (cols.coste_hora !== undefined)
    stmts.push(
      ...sentenciasTarifa(
        db,
        id,
        { desde: nowStamp().slice(0, 10), coste_hora: cols.coste_hora === null ? null : Number(cols.coste_hora) },
        quien,
      ),
    );
  const claves = Object.keys(cols);
  if (claves.length)
    stmts.push(
      db
        .prepare(`UPDATE usuarios SET ${claves.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`)
        .bind(...Object.values(cols), id),
    );
  const deRelacion = relacion ? Object.keys(relacion.cols) : [];
  if (relacion && deRelacion.length)
    stmts.push(
      db
        .prepare(
          `UPDATE relaciones SET ${deRelacion.map((k) => `${k} = ?`).join(', ')}
           WHERE usuario_id = ? AND organizacion_id = ?`,
        )
        .bind(...Object.values(relacion.cols), id, relacion.org),
    );
  if (cols.activo === 0) stmts.push(db.prepare('DELETE FROM sesiones WHERE usuario_id = ?').bind(id));
  if (stmts.length) await db.batch(stmts);
}

/** Cambia la contraseña y cierra las sesiones de la persona, menos la que está usando. */
export async function cambiarContrasena(
  db: D1Database,
  id: number,
  password: string,
  sesionActual: string,
): Promise<void> {
  const { hash, salt } = await hashPassword(password);
  await db.batch([
    db
      .prepare('UPDATE usuarios SET password_hash = ?, password_salt = ?, debe_cambiar_contrasena = 0 WHERE id = ?')
      .bind(hash, salt, id),
    db.prepare('DELETE FROM sesiones WHERE usuario_id = ? AND token_hash <> ?').bind(id, sesionActual),
  ]);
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
      `SELECT u.id, u.nombre, r.rol, u.especialidad, u.horas_semana,
         (SELECT COUNT(*) FROM ordenes o WHERE o.asignado_id = u.id
            AND o.estado IN ('asignada', 'en_curso', 'en_espera')) AS ordenes_abiertas,
         (SELECT COALESCE(SUM(o.horas_estimadas), 0) FROM ordenes o WHERE o.asignado_id = u.id
            AND o.estado IN ('asignada', 'en_curso', 'en_espera')) AS horas_pendientes,
         (SELECT x.desde || ' ' || x.hasta FROM ausencias x WHERE x.usuario_id = u.id AND x.organizacion_id = ?1
            AND x.hasta >= date('now') ORDER BY x.desde LIMIT 1) AS ausencia
       FROM relaciones r JOIN usuarios u ON u.id = r.usuario_id
       WHERE u.activo = 1 AND u.tecnica = 0 AND r.organizacion_id = ?1 AND r.estado = 'activa'
         AND (r.hasta IS NULL OR r.hasta > datetime('now'))
         AND r.rol IN ('tecnico', 'responsable', 'administrador')
       ORDER BY r.rol = 'tecnico' DESC, u.nombre`,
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
      ausencia: string | null;
    }>()
    .then((r) => r.results);
}
