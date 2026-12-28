import type { Context, MiddlewareHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { AppEnv } from '../env.ts';
import { auditar } from './auditoria.ts';
import { fail } from './errors.ts';

const READ_METHODS = ['GET', 'HEAD'];

/** Cabeceras de seguridad en todo lo que responde el Worker. */
export const securityHeaders: MiddlewareHandler<AppEnv> = async (c, next) => {
  await next();
  c.header('X-Frame-Options', 'DENY');
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Strict-Transport-Security', 'max-age=31536000');
};

/** Modo mantenimiento (`MAINTENANCE = "1"`, por ejemplo al trasladar la base de datos): se puede mirar, no cambiar. */
export const maintenance: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.env?.MAINTENANCE === '1' && !READ_METHODS.includes(c.req.method)) {
    fail(503, 'Estamos mejorando el programa: vuelve a intentarlo en un par de minutos');
  }
  await next();
};

/** Protección CSRF: lo que cambia datos tiene que venir de la propia web (o sin cabecera Origin). */
export const sameOrigin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!READ_METHODS.includes(c.req.method)) {
    const origin = c.req.header('origin');
    let host = '';
    try {
      host = origin ? new URL(origin).host : '';
    } catch {
      // «null» u otro valor raro: no coincide.
    }
    if (origin && host !== new URL(c.req.url).host) fail(403, 'Origen no permitido');
  }
  await next();
};

/** Cada petición lleva un identificador (el de Cloudflare si viene) para unir los apuntes de una misma operación. */
export const correlacion: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.set('correlacion', (c.req.header('cf-ray') ?? crypto.randomUUID()).slice(0, 64));
  await next();
};

/** Rutas de administración: un intento denegado en ellas queda en la auditoría (posible escalada de privilegios). */
const RUTAS_ADMINISTRACION = [
  '/api/organizaciones',
  '/api/usuarios',
  '/api/invitaciones',
  '/api/cuentas-tecnicas',
  '/api/delegaciones',
  '/api/soporte',
  '/api/emergencia',
  '/api/auditoria',
  '/api/maestros',
  '/api/taxonomia',
  '/api/ajustes',
  '/api/tareas-automaticas',
];

/**
 * Si una petición de administración se deniega (403) a alguien con sesión, se apunta en la auditoría sin retrasar la
 * respuesta. No se apuntan los 404: para no revelar qué existe, lo de otras organizaciones responde como si no
 * existiera.
 */
export function auditarDenegacion(err: Error, c: Context<AppEnv>): void {
  if (!(err instanceof HTTPException) || err.status !== 403) return;
  const path = c.req.path;
  if (!RUTAS_ADMINISTRACION.some((r) => path === r || path.startsWith(`${r}/`))) return;
  let u;
  try {
    u = c.get('user');
  } catch {
    return;
  }
  if (!u || !c.env?.DB) return;
  const trabajo = auditar(c, {
    accion: 'acceso.denegado',
    modulo: path.split('/')[2] ?? '',
    resultado: 'denegado',
    detalle: `${c.req.method} ${path}: ${err.message}`,
  })
    .run()
    .catch((e: unknown) => console.error(e));
  try {
    c.executionCtx.waitUntil(trabajo);
  } catch {
    // Sin contexto de ejecución (no debería pasar en el Worker): se deja correr.
  }
}
