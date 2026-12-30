import type { Context } from 'hono';
import type { AppEnv } from '../env.ts';

/** Hace una petición a la API dentro del mismo Worker (la app de siempre, con sus reglas y permisos). */
export type Despachar = (r: Request, env: AppEnv['Bindings'], ctx: ExecutionContext) => Promise<Response>;

/**
 * Pide algo a la API como quien hace la petición en curso: con sus cookies o su credencial, desde su origen y con la
 * misma correlación, así quedan juntos en la auditoría. Valen las mismas reglas, permisos y restricciones que si lo
 * pidiera directamente. Lo usan las operaciones en bloque y las integraciones.
 */
export async function pedirComo(
  c: Context<AppEnv>,
  despachar: Despachar,
  method: string,
  ruta: string,
  body?: unknown,
  cabeceras: Record<string, string> = {},
): Promise<{ ok: boolean; status: number; datos: Record<string, unknown> }> {
  const headers = new Headers({ 'content-type': 'application/json', 'cf-ray': c.get('correlacion') ?? '' });
  for (const h of ['cookie', 'origin', 'authorization']) {
    const x = c.req.header(h);
    if (x) headers.set(h, x);
  }
  for (const [k, v] of Object.entries(cabeceras)) headers.set(k, v);
  const r = await despachar(
    new Request(new URL(ruta, c.req.url), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    c.env,
    contextoDe(c),
  );
  const datos = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: r.ok, status: r.status, datos };
}

/** El contexto de ejecución del Worker; en las pruebas no hay, y se usa uno que no hace nada. */
export function contextoDe(c: Context<AppEnv>): ExecutionContext {
  try {
    return c.executionCtx as unknown as ExecutionContext;
  } catch {
    return { waitUntil: () => undefined, passThroughOnException: () => undefined } as unknown as ExecutionContext;
  }
}
