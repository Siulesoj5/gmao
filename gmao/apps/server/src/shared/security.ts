import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../env.ts';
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
