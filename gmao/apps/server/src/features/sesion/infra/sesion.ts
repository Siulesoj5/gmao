import type { Context, MiddlewareHandler } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import type { AppEnv } from '../../../env.ts';
import { randomHex, sha256 } from '../../../shared/crypto.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp } from '../../../shared/http.ts';
import { auditar, sentenciaAuditoria } from '../../../shared/auditoria.ts';
import type { PersonaSesion, SesionAbierta, SessionUser } from '../../../shared/user.ts';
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
import {
  caducadaPorInactividad,
  cuentaComoActividad,
  esSensible,
  type EstadoSegundoFactor,
  estadoSegundoFactor,
  permitidaSinSegundoFactor,
  segundoFactorObligatorio,
  tocaApuntarActividad,
  verificadaHacePoco,
} from '../domain/proteccion.ts';
import {
  apuntarActividad,
  apuntarConexion,
  guardarSesion,
  personaActiva,
  personaDeCredencial,
  personaDeSesion,
} from './d1-repo.ts';

type C = Context<AppEnv>;

const esHttps = (c: C) => new URL(c.req.url).protocol === 'https:';

/** Abre una sesión para la persona y deja la cookie en la respuesta. */
export async function abrirSesion(c: C, usuarioId: number): Promise<void> {
  const token = randomHex(32);
  const caduca = new Date(Date.now() + DIAS_SESION * 86_400_000);
  await guardarSesion(c.env.DB, await sha256(token), usuarioId, caduca, nowStamp());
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
  const conSesion = token ? await personaDeSesion(c.env.DB, await sha256(token), new Date()) : null;
  const persona: PersonaSesion | null = token
    ? conSesion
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
  if (conSesion) {
    const estado = await comprobarSesion(c, conSesion, user);
    if (estado === 'pendiente') {
      // Con la contraseña sola no se ve en qué organizaciones trabaja ni qué puede hacer.
      c.set('user', { ...user, org: null, permisos: [], organizaciones: [], administra: [], audita: [] });
      return next();
    }
    if (estado === 'por_configurar') {
      c.set('user', user);
      return next();
    }
  } else if (esSensible(c.req.method, c.req.path))
    fail(403, 'Esto solo lo puede hacer una persona, no una integración');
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

/** Inactividad, segundo factor y, en las operaciones sensibles, haber confirmado la identidad hace poco. */
async function comprobarSesion(c: C, s: SesionAbierta, user: SessionUser): Promise<EstadoSegundoFactor> {
  const db = c.env.DB;
  const ahora = Date.now();
  if (caducadaPorInactividad(s.ultima_actividad, user.seguridad.minutos_inactividad, ahora)) {
    await db.batch([
      db.prepare('DELETE FROM sesiones WHERE token_hash = ?').bind(s.token_hash),
      sentenciaAuditoria(db, {
        organizacion_id: user.org?.id ?? null,
        usuario_id: user.id,
        accion: 'sesion.inactividad',
        objeto: `usuario:${user.id}`,
        correlacion: c.get('correlacion') ?? '',
      }),
    ]);
    fail(401, 'La sesión se ha cerrado por no usarla: vuelve a entrar');
  }
  if (cuentaComoActividad(c.req.method, c.req.path) && tocaApuntarActividad(s.ultima_actividad, ahora))
    c.executionCtx.waitUntil(
      apuntarActividad(db, s.token_hash, nowStamp(new Date(ahora))).catch((err: unknown) => console.error(err)),
    );
  c.set('sesion', s);
  const estado = estadoDe(s, user);
  if (!permitidaSinSegundoFactor(estado, c.req.path))
    fail(
      403,
      estado === 'pendiente' ? 'Falta el código del segundo factor' : 'Antes tienes que configurar el segundo factor',
    );
  // 428: la petición es buena, pero antes hay que confirmar quién la hace. La pantalla lo pide y la repite.
  if (esSensible(c.req.method, c.req.path) && !verificadaHacePoco(s.verificada, ahora))
    fail(428, 'Confirma que eres tú para seguir');
  return estado;
}

/** En qué punto está el segundo factor de esta sesión. */
export const estadoDe = (s: SesionAbierta, user: SessionUser): EstadoSegundoFactor =>
  estadoSegundoFactor({
    configurado: Boolean(s.factor_configurado),
    comprobado: s.segundo_factor !== null,
    obligatorio: segundoFactorObligatorio(user, user),
  });

/** Módulo apagado, organización en solo lectura y auditoría de lo que mira el soporte. */
function comprobarOrganizacion(c: C): void {
  const u = c.get('user');
  const modulo = moduloDeRuta(c.req.path);
  if (modulo && !u.modulos[modulo]) fail(403, motivoModuloCerrado(u, modulo));
  const motivo = bloqueoEscritura(c.req.method, c.req.path, {
    soloLectura: u.org ? soloLectura(u.org.estado) : false,
    soporte: u.soporte,
    soporteEscribe: u.soporte_escritura,
    derecho: u.org && soloLecturaPorDerecho(u.derecho) ? motivoSoloLectura(u.derecho) : null,
  });
  if (motivo) fail(403, motivo);
  // Lo que se cambia con un acceso de emergencia en curso queda apuntado, para poder revisarlo después.
  if (u.emergencia.hasta && !['GET', 'HEAD'].includes(c.req.method)) {
    const apunte = auditar(c, { accion: 'emergencia.uso', detalle: `${c.req.method} ${c.req.path}` })
      .run()
      .catch((err: unknown) => console.error(err));
    c.executionCtx.waitUntil(apunte);
  }
  if (u.soporte && u.org) {
    const apunte = auditar(c, {
      accion: ['GET', 'HEAD'].includes(c.req.method) ? 'soporte.consulta' : 'soporte.escritura',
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
