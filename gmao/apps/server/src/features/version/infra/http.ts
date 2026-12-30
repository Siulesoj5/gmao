import { Hono } from 'hono';
import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { tiene } from '../../../shared/acceso.ts';
import { reply } from '../../../shared/contract.ts';
import { VERSION_API } from '../../../shared/version.ts';
import { CONECTORES } from '../../integraciones/domain/conectores.ts';
import { MIGRACIONES } from '../domain/migraciones.ts';
import {
  cabecerasRetirada,
  compatibilidad,
  OBSOLESCENCIAS,
  type Obsolescencia,
  PUBLICACIONES,
  retiradaDe,
  VERSION_PLATAFORMA,
} from '../domain/version.ts';

/**
 * Versión instalada, compatibilidad y notas de publicación (ADR 0064). Lo ve cualquiera que haya entrado; el estado del
 * esquema de la base de datos, solo quien gestiona los ajustes. Se monta en /api/version.
 */
export const version = new Hono<AppEnv>();

async function aplicadas(db: D1Database): Promise<string[] | null> {
  try {
    const { results } = await db.prepare('SELECT name FROM d1_migrations ORDER BY id').all<{ name: string }>();
    return results.map((r) => r.name);
  } catch {
    // Sin la tabla de Wrangler (una base montada a mano) no se sabe qué migraciones tiene.
    return null;
  }
}

version.get('/', async (c) => {
  const u = c.get('user');
  const esquema = tiene(u, 'ajustes.gestionar')
    ? { esperadas: MIGRACIONES.length, ...compatibilidad(MIGRACIONES, await aplicadas(c.env.DB)) }
    : null;
  return reply<'getVersion'>(c, {
    plataforma: VERSION_PLATAFORMA,
    api: { actual: VERSION_API, admitidas: [VERSION_API] },
    esquema,
    conectores: Object.entries(CONECTORES).map(([clave, k]) => ({ clave, nombre: k.nombre, version: k.version })),
    publicaciones: PUBLICACIONES.map((p) => ({ ...p, cambios: [...p.cambios] })),
    obsolescencias: OBSOLESCENCIAS.map((o) => ({ ...o, metodo: o.metodo ?? null, ruta: o.ruta ?? null })),
  });
});

/**
 * Avisa en cada respuesta de una ruta en retirada, con las cabeceras de las normas, y deja de contestarla (410) cuando
 * llega su fecha. Va después de quitar el número de versión de la ruta.
 */
export function avisoRetirada(lista: readonly Obsolescencia[] = OBSOLESCENCIAS): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const o = lista.length ? retiradaDe(lista, c.req.method, c.req.path.replace(/^\/api/, '')) : undefined;
    if (!o) return next();
    const cabeceras = cabecerasRetirada(o);
    if (new Date().toISOString().slice(0, 10) >= o.retirada) {
      for (const [k, v] of Object.entries(cabeceras)) c.header(k, v);
      return c.json({ error: `Ya no está disponible desde el ${o.retirada}. Usa ${o.sustituto}` }, 410);
    }
    await next();
    for (const [k, v] of Object.entries(cabeceras)) c.header(k, v);
  };
}
