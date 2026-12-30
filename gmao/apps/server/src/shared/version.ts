import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../env.ts';
import { contextoDe, type Despachar } from './subpeticion.ts';

/**
 * Versión de la API. La actual es la 1 y se puede pedir con su número (`/api/v1/...`) o sin él (`/api/...`), que es la
 * misma. Cada respuesta dice con qué versión se ha contestado en la cabecera `API-Version`. Un programa externo debería
 * llamar siempre con el número: cuando haya una versión 2, la 1 seguirá contestando igual mientras se mantenga, y una
 * versión que no existe responde 404 en vez de contestar con otra.
 */
export const VERSION_API = 1;
const CON_VERSION = /^\/api\/v(\d+)(\/.*)?$/;

export function versionada(despachar: Despachar): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const m = CON_VERSION.exec(c.req.path);
    if (!m) {
      await next();
      c.header('API-Version', String(VERSION_API));
      return;
    }
    if (Number(m[1]) !== VERSION_API) {
      c.header('API-Version', String(VERSION_API));
      return c.json({ error: `La versión ${m[1]} de la API no existe: la actual es la ${String(VERSION_API)}` }, 404);
    }
    // La misma petición, sin el número de versión: pasa por las mismas reglas, sesión y permisos.
    const url = new URL(c.req.url);
    url.pathname = `/api${m[2] ?? ''}`;
    return despachar(new Request(url, c.req.raw), c.env, contextoDe(c));
  };
}
