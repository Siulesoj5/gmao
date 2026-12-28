import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../env.ts';
import { sha256 } from './crypto.ts';
import { fail } from './errors.ts';

/** Cabecera de la respuesta que cuenta qué pasó con la clave: `repetida` o `en-curso`. */
export const CABECERA_REPETICION = 'Idempotencia';

/** Respuesta más larga que se guarda, en caracteres (una fila de D1 no puede pasar de 2 MB). */
const RESPUESTA_MAXIMA = 200_000;

/**
 * Rutas de cuentas y credenciales: no se guarda nada de ellas, porque lo que reciben o devuelven puede llevar
 * contraseñas, códigos o credenciales que solo se enseñan una vez.
 */
const SIN_GUARDAR = /^\/api\/(entrar|salir|primera-cuenta|ver-como|yo|usuarios|invitaciones|cuentas-tecnicas)(\/|$)/;

const YA_PEDIDO =
  'Esto ya se había enviado y no se sabe si llegó a guardarse: recarga la pantalla y compruébalo antes de repetirlo';

/**
 * Una escritura con la cabecera `Idempotency-Key` se hace una sola vez, aunque llegue repetida: la segunda recibe la
 * respuesta de la primera. Si la primera se rechazó (4xx), se puede volver a intentar con la misma clave. Va después de comprobar
 * la sesión, porque cada clave es de una persona. Ver docs/ingenieria/adr/0021-peticiones-repetidas.md.
 */
export const sinRepetir: MiddlewareHandler<AppEnv> = async (c, next) => {
  const clave = c.req.header('idempotency-key');
  const u = c.get('user');
  if (clave === undefined || !u || c.req.method === 'GET' || c.req.method === 'HEAD' || SIN_GUARDAR.test(c.req.path))
    return next();
  if (!/^[\w-]{16,64}$/.test(clave)) fail(400, 'La cabecera Idempotency-Key no es válida');

  const db = c.env.DB;
  const url = new URL(c.req.url);
  // Se lee de una copia: la ruta tiene que poder leer el cuerpo después.
  const cuerpo = await c.req.raw.clone().text();
  const huella = await sha256(
    JSON.stringify([c.req.method, url.pathname + url.search, u.org?.id ?? null, await sha256(cuerpo)]),
  );
  const alta = await db
    .prepare('INSERT INTO claves_peticion (usuario_id, clave, huella) VALUES (?, ?, ?) ON CONFLICT DO NOTHING')
    .bind(u.id, clave, huella)
    .run();

  if (!alta.meta.changes) {
    const previa = await db
      .prepare('SELECT huella, estado, respuesta FROM claves_peticion WHERE usuario_id = ? AND clave = ?')
      .bind(u.id, clave)
      .first<{ huella: string; estado: number | null; respuesta: string | null }>();
    if (previa && previa.huella !== huella) fail(422, 'Esta clave ya se usó para otra petición');
    if (!previa || previa.estado === null || previa.respuesta === null) {
      c.header(CABECERA_REPETICION, 'en-curso');
      return c.json({ error: YA_PEDIDO }, 409);
    }
    return new Response(previa.respuesta, {
      status: previa.estado,
      headers: { 'content-type': 'application/json', [CABECERA_REPETICION]: 'repetida' },
    });
  }

  await next();

  // Con un error interno no se sabe si algo llegó a guardarse: la clave se queda «en curso».
  if (c.res.status >= 500) return;
  // Lo que sigue no puede estropear una respuesta ya buena: si falla, la clave se queda «en curso» y no se repite nada.
  try {
    if (!c.res.ok) {
      await db.prepare('DELETE FROM claves_peticion WHERE usuario_id = ? AND clave = ?').bind(u.id, clave).run();
      return;
    }
    const respuesta = await c.res.clone().text();
    await db
      .prepare('UPDATE claves_peticion SET estado = ?, respuesta = ? WHERE usuario_id = ? AND clave = ?')
      .bind(c.res.status, respuesta.length > RESPUESTA_MAXIMA ? null : respuesta, u.id, clave)
      .run();
  } catch (err) {
    console.error('No se ha podido guardar el resultado de la petición', err);
  }
};

/** Tarea programada: olvida las claves de hace más de un día. */
export const olvidarClaves = async (db: D1Database): Promise<number> =>
  (await db.prepare("DELETE FROM claves_peticion WHERE creada < datetime('now', '-1 day')").run()).meta.changes;
