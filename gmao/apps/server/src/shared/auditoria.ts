import type { Context } from 'hono';
import type { AppEnv } from '../env.ts';
import { type Cambio, guardarCambios } from './cambios.ts';

/**
 * Registro de auditoría: lo que hacen los administradores (estados, módulos, permisos, copias a entornos de prueba),
 * los accesos (entradas, fallos, salidas, sesiones cerradas, intentos denegados en la administración) y todo lo que
 * mira el soporte. Se guarda en la misma tanda de sentencias que el cambio, para que no se pierda.
 *
 * Los apuntes no se cambian ni se borran (la migración 0013 lo impide en la propia base de datos). Nunca llevan
 * contraseñas, tokens ni otros secretos: solo quién, cuándo, dónde, qué, sobre qué, con qué resultado y por qué.
 */
export interface Apunte {
  organizacion_id: number | null;
  usuario_id: number | null;
  accion: string;
  detalle?: string;
  /** Parte del programa. Si no se da, la primera palabra de la acción («organizacion.estado» → «organizacion»). */
  modulo?: string;
  /** Sobre qué se hizo, como «tipo:id». */
  objeto?: string;
  resultado?: 'ok' | 'denegado' | 'error';
  motivo?: string;
  iniciador?: Iniciador;
  /** La persona real que está detrás (en la «vista de usuario»). */
  actuando_por?: number | null;
  correlacion?: string;
  entorno?: 'produccion' | 'prueba';
  /** Los campos que cambiaron, con lo de antes y lo de después. */
  cambios?: readonly Cambio[];
}

/**
 * Quién inicia lo que se apunta: una persona, el soporte, el propio programa (tareas programadas), la «vista» o una
 * cuenta técnica (una integración).
 */
export type Iniciador = 'persona' | 'soporte' | 'sistema' | 'vista' | 'tecnica';

const valores = (a: Apunte) =>
  [
    a.organizacion_id,
    a.usuario_id,
    a.accion.slice(0, 60),
    (a.detalle ?? '').slice(0, 500),
    (a.modulo ?? a.accion.split('.')[0] ?? '').slice(0, 40),
    (a.objeto ?? '').slice(0, 60),
    a.resultado ?? 'ok',
    (a.motivo ?? '').slice(0, 300),
    a.iniciador ?? 'persona',
    a.actuando_por ?? null,
    (a.correlacion ?? '').slice(0, 64),
    a.entorno ?? 'produccion',
    guardarCambios(a.cambios ?? []),
  ] as const;

export const sentenciaAuditoria = (db: D1Database, a: Apunte): D1PreparedStatement =>
  db
    .prepare(
      `INSERT INTO auditoria (organizacion_id, usuario_id, accion, detalle, modulo, objeto, resultado, motivo, iniciador,
         actuando_por, correlacion, entorno, cambios) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(...valores(a));

/**
 * La misma sentencia, pero solo apunta si la sentencia anterior del lote cambió alguna fila (por ejemplo, una
 * actualización condicionada a la versión): así no queda un apunte de un cambio que no llegó a hacerse.
 */
export function sentenciaAuditoriaSiCambio(db: D1Database, a: Apunte): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO auditoria (organizacion_id, usuario_id, accion, detalle, modulo, objeto, resultado, motivo, iniciador,
         actuando_por, correlacion, entorno, cambios) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE changes() > 0`,
    )
    .bind(...valores(a));
}

/**
 * Un apunte hecho desde una petición: rellena quién (y quién está detrás en la «vista de usuario»), la organización
 * en la que se trabaja, su entorno, si entra por soporte y el identificador de la petición.
 */
export function apunteDesde(
  c: Context<AppEnv>,
  a: Omit<Apunte, 'usuario_id' | 'organizacion_id'> & {
    organizacion_id?: number | null;
  },
): Apunte {
  const u = c.get('user');
  const viewer = c.get('viewer');
  return {
    iniciador: viewer ? 'vista' : u.soporte ? 'soporte' : u.tecnica ? 'tecnica' : 'persona',
    actuando_por: viewer?.id ?? null,
    correlacion: c.get('correlacion') ?? '',
    entorno: u.org?.entorno ?? 'produccion',
    ...a,
    organizacion_id: a.organizacion_id === undefined ? (u.org?.id ?? null) : a.organizacion_id,
    usuario_id: u.id,
  };
}

/** Atajo: la sentencia del apunte hecho desde una petición. */
export const auditar = (c: Context<AppEnv>, a: Parameters<typeof apunteDesde>[1]): D1PreparedStatement =>
  sentenciaAuditoria(c.env.DB, apunteDesde(c, a));
