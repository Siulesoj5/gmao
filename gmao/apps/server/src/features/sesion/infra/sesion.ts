import type { Context, MiddlewareHandler } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import type { AppEnv } from '../../../env.ts';
import { randomHex, sha256 } from '../../../shared/crypto.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp } from '../../../shared/http.ts';
import type { SessionUser } from '../../../shared/user.ts';
import {
  COOKIE_SESION,
  COOKIE_VER_COMO,
  DIAS_SESION,
  permitidaConContrasenaTemporal,
  permitidaViendoComo,
  RUTAS_PUBLICAS,
  tocaApuntarConexion,
} from '../domain/reglas.ts';
import { apuntarConexion, guardarSesion, personaActiva, personaDeSesion } from './d1-repo.ts';

type C = Context<AppEnv>;

const esHttps = (c: C) => new URL(c.req.url).protocol === 'https:';

/** Abre una sesión para la persona y deja la cookie en la respuesta. */
export async function abrirSesion(c: C, usuarioId: number): Promise<void> {
  const token = randomHex(32);
  const caduca = new Date(Date.now() + DIAS_SESION * 86_400_000);
  await guardarSesion(c.env.DB, await sha256(token), usuarioId, caduca);
  setCookie(c, COOKIE_SESION, token, {
    httpOnly: true,
    secure: esHttps(c),
    sameSite: 'Lax',
    path: '/',
    expires: caduca,
  });
}

export function ponerCookieVerComo(c: C, usuarioId: number): void {
  setCookie(c, COOKIE_VER_COMO, String(usuarioId), { httpOnly: true, secure: esHttps(c), sameSite: 'Lax', path: '/' });
}

/**
 * Cada petición a /api/ (salvo las públicas) necesita una sesión abierta. Va antes que las rutas.
 * La sesión se lee siempre de la base de datos: un cambio de permisos o una baja se nota al momento.
 */
export const requireSession: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (RUTAS_PUBLICAS.has(c.req.path)) return next();
  const token = getCookie(c, COOKIE_SESION);
  const user = token ? await personaDeSesion(c.env.DB, await sha256(token), new Date()) : null;
  if (!user) return fail(401, 'Inicia sesión');
  recordarConexion(c, user);
  if (user.debe_cambiar_contrasena && !permitidaConContrasenaTemporal(c.req.path)) {
    fail(403, 'Antes tienes que poner tu propia contraseña');
  }
  const verComo = Number(getCookie(c, COOKIE_VER_COMO) || 0);
  const otra =
    verComo && user.rol === 'administrador' && verComo !== user.id ? await personaActiva(c.env.DB, verComo) : null;
  if (otra) {
    c.set('viewer', user);
    // Quien aún no ha puesto su contraseña se ve igual: la pantalla de cambiarla es suya, no de quien mira.
    c.set('user', { ...otra, debe_cambiar_contrasena: 0, viendo_por: { id: user.id, nombre: user.nombre } });
    if (!permitidaViendoComo(c.req.method, c.req.path))
      fail(403, 'Estás en la vista de usuario: no se puede cambiar nada');
  } else {
    c.set('user', user);
  }
  await next();
};

/** Apunta la última conexión sin retrasar la respuesta. */
function recordarConexion(c: C, user: SessionUser): void {
  const ahora = Date.now();
  if (!tocaApuntarConexion(user.ultima_conexion, ahora)) return;
  const trabajo = apuntarConexion(c.env.DB, user.id, nowStamp(new Date(ahora))).catch((err: unknown) =>
    console.error(err),
  );
  c.executionCtx.waitUntil(trabajo);
}
