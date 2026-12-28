import type { Context, MiddlewareHandler } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import type { AppEnv } from '../../../env.ts';
import { randomHex, sha256 } from '../../../shared/crypto.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp } from '../../../shared/http.ts';
import { auditar } from '../../../shared/auditoria.ts';
import type { PersonaSesion, SessionUser } from '../../../shared/user.ts';
import { soloLectura } from '../../organizaciones/domain/estados.ts';
import { motivoModuloCerrado } from '../../../shared/acceso.ts';
import { motivoSoloLectura, soloLecturaPorDerecho } from '../../derechos/domain/reglas.ts';
import { moduloDeRuta } from '../../organizaciones/domain/herencia.ts';
import { cargarContexto } from '../../organizaciones/infra/contexto.ts';
import {
  bloqueoEscritura,
  COOKIE_ORGANIZACION,
  COOKIE_SESION,
  COOKIE_VER_COMO,
  DIAS_SESION,
  permitidaConContrasenaTemporal,
  permitidaViendoComo,
  RUTAS_PUBLICAS,
  tocaApuntarConexion,
} from '../domain/reglas.ts';
import { apuntarConexion, guardarSesion, personaActiva, personaDeCredencial, personaDeSesion } from './d1-repo.ts';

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

export function ponerCookieOrganizacion(c: C, organizacionId: number): void {
  setCookie(c, COOKIE_ORGANIZACION, String(organizacionId), {
    httpOnly: true,
    secure: esHttps(c),
    sameSite: 'Lax',
    path: '/',
  });
}

export function ponerCookieVerComo(c: C, usuarioId: number): void {
  setCookie(c, COOKIE_VER_COMO, String(usuarioId), { httpOnly: true, secure: esHttps(c), sameSite: 'Lax', path: '/' });
}

/**
 * Cada petición a /api/ (salvo las públicas) necesita una sesión abierta. Va antes que las rutas.
 * La sesión se lee siempre de la base de datos: un cambio de permisos o una baja se nota al momento. Con ella se
 * calcula la organización en la que se trabaja y los permisos allí (ver organizaciones/infra/contexto.ts), y se
 * comprueba que el módulo está activado y que la organización deja cambiar datos.
 */
export const requireSession: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (RUTAS_PUBLICAS.has(c.req.path)) return next();
  const token = getCookie(c, COOKIE_SESION);
  // Las cuentas técnicas (integraciones) no tienen cookie: mandan su credencial en «Authorization: Bearer …».
  const credencial = token ? null : /^Bearer ([0-9a-f]{64})$/.exec(c.req.header('authorization') ?? '')?.[1];
  const persona = token
    ? await personaDeSesion(c.env.DB, await sha256(token), new Date())
    : credencial
      ? await personaDeCredencial(c.env.DB, await sha256(credencial), new Date())
      : null;
  if (!persona) return fail(401, 'Inicia sesión');
  recordarConexion(c, persona);
  if (persona.debe_cambiar_contrasena && !permitidaConContrasenaTemporal(c.req.path)) {
    fail(403, 'Antes tienes que poner tu propia contraseña');
  }
  const pedida = Number(getCookie(c, COOKIE_ORGANIZACION) || 0) || null;
  const conContexto = async (p: PersonaSesion, org = pedida): Promise<SessionUser> => ({
    ...p,
    ...(await cargarContexto(c.env.DB, p, org, nowStamp())),
  });
  const user = await conContexto(persona);
  const verComo = Number(getCookie(c, COOKIE_VER_COMO) || 0);
  const otra =
    verComo && !persona.tecnica && user.rol === 'administrador' && verComo !== user.id
      ? await personaActiva(c.env.DB, verComo)
      : null;
  if (otra) {
    c.set('viewer', user);
    // Se mira en la organización en la que trabaja quien mira.
    const vista = await conContexto(otra, user.org?.id ?? pedida);
    // Solo se mira dentro de lo que administra quien mira: nada de otras organizaciones de esa persona.
    if (!vista.org || !user.administra.includes(vista.org.id))
      fail(403, 'Solo puedes ver como alguien en una organización que administras');
    // Quien aún no ha puesto su contraseña se ve igual: la pantalla de cambiarla es suya, no de quien mira.
    c.set('user', {
      ...vista,
      organizaciones: vista.organizaciones.filter((o) => user.administra.includes(o.id)),
      debe_cambiar_contrasena: 0,
      viendo_por: { id: user.id, nombre: user.nombre },
    });
    if (!permitidaViendoComo(c.req.method, c.req.path))
      fail(403, 'Estás en la vista de usuario: no se puede cambiar nada');
  } else {
    c.set('user', user);
  }
  comprobarOrganizacion(c);
  await next();
};

/** Módulo apagado, organización en solo lectura y auditoría de lo que mira el soporte. */
function comprobarOrganizacion(c: C): void {
  const u = c.get('user');
  const modulo = moduloDeRuta(c.req.path);
  if (modulo && !u.modulos[modulo]) fail(403, motivoModuloCerrado(u, modulo));
  const motivo = bloqueoEscritura(c.req.method, c.req.path, {
    soloLectura: u.org ? soloLectura(u.org.estado) : false,
    soporte: u.soporte,
    derecho: u.org && soloLecturaPorDerecho(u.derecho) ? motivoSoloLectura(u.derecho) : null,
  });
  if (motivo) fail(403, motivo);
  if (u.soporte && u.org) {
    const apunte = auditar(c, {
      accion: 'soporte.consulta',
      modulo: 'soporte',
      detalle: `${c.req.method} ${c.req.path}`,
    })
      .run()
      .catch((err: unknown) => console.error(err));
    c.executionCtx.waitUntil(apunte);
  }
}

/** Apunta la última conexión sin retrasar la respuesta. */
function recordarConexion(c: C, user: PersonaSesion): void {
  const ahora = Date.now();
  if (!tocaApuntarConexion(user.ultima_conexion, ahora)) return;
  const trabajo = apuntarConexion(c.env.DB, user.id, nowStamp(new Date(ahora))).catch((err: unknown) =>
    console.error(err),
  );
  c.executionCtx.waitUntil(trabajo);
}
