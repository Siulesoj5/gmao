import { Hono } from 'hono';
import { deleteCookie, getCookie } from 'hono/cookie';
import type { AppEnv } from '../../../env.ts';
import { sentenciaAuditoria } from '../../../shared/auditoria.ts';
import { reply } from '../../../shared/contract.ts';
import { sha256, verifyPassword } from '../../../shared/crypto.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, readBody, text } from '../../../shared/http.ts';
import { cargarDemo } from '../../demo/infra/cargar.ts';
import { checkEmail, checkPassword } from '../../usuarios/domain/credenciales.ts';
import { contarPersonas, crearPersona, relacionadaCon } from '../../usuarios/infra/d1-repo.ts';
import { demasiadosFallos } from '../domain/limites.ts';
import { COOKIE_ORGANIZACION, COOKIE_SESION, COOKIE_VER_COMO } from '../domain/reglas.ts';
import {
  apuntarFallo,
  borrarFallos,
  borrarSesion,
  candidataParaEntrar,
  contarFallos,
  personaActiva,
} from './d1-repo.ts';
import { abrirSesion, ponerCookieOrganizacion, ponerCookieVerComo } from './sesion.ts';

/** Entrar, salir, primer arranque y «vista de usuario». Se monta en /api. */
export const sesion = new Hono<AppEnv>();

sesion.get('/estado-inicial', async (c) =>
  reply<'getEstadoInicial'>(c, { necesitaPrimeraCuenta: (await contarPersonas(c.env.DB)) === 0 }),
);

/**
 * Primer arranque: crea el primer administrador y entra con él. Con `demo`, además carga los datos de demostración
 * (ver features/demo/) y entra en la Planta Norte.
 */
sesion.post('/primera-cuenta', async (c) => {
  if ((await contarPersonas(c.env.DB)) > 0) fail(403, 'El programa ya está configurado');
  const b = await readBody<{ nombre: string; email: string; password: string; demo: boolean }>(c);
  const id = await crearPersona(c.env.DB, {
    nombre: text(b.nombre, 'el nombre', 100),
    email: checkEmail(b.email),
    password: checkPassword(b.password),
    rol: 'administrador',
    especialidad: '',
    contrasenaTemporal: false,
  });
  if (b.demo === true)
    ponerCookieOrganizacion(c, await cargarDemo(c.env.DB, id, String(b.password), nowStamp().slice(0, 10)));
  await abrirSesion(c, id);
  return reply<'postPrimeraCuenta'>(c, { ok: true });
});

sesion.post('/entrar', async (c) => {
  const b = await readBody<{ email: string; password: string }>(c);
  const db = c.env.DB;
  const email = String(b.email ?? '')
    .trim()
    .toLowerCase()
    .slice(0, 200);
  const claveConexion = await sha256(`ip:${c.req.header('cf-connecting-ip') ?? ''}`);
  const claveEmail = await sha256(`email:${email}`);
  const correlacion = c.get('correlacion') ?? '';
  // Los intentos quedan en la auditoría sin el email ni la contraseña: si la cuenta existe, con su id; si no, sin nada
  // que identifique lo que se escribió. La respuesta es la misma en los dos casos, para no revelar quién tiene cuenta.
  const apunte = (
    accion: string,
    resultado: 'ok' | 'denegado',
    quien: { id: number; organizacion_id: number } | null,
  ) =>
    sentenciaAuditoria(db, {
      organizacion_id: quien?.organizacion_id ?? null,
      usuario_id: quien?.id ?? null,
      accion,
      modulo: 'sesion',
      resultado,
      objeto: quien ? `usuario:${quien.id}` : '',
      correlacion,
    });
  const p = await candidataParaEntrar(db, email);
  if (demasiadosFallos(...(await contarFallos(db, claveEmail, claveConexion)))) {
    await apunte('sesion.bloqueo', 'denegado', p).run();
    fail(429, 'Demasiados intentos fallidos. Espera 15 minutos y vuelve a probar.');
  }
  if (!p || !(await verifyPassword(String(b.password ?? ''), p.password_hash, p.password_salt))) {
    await apuntarFallo(db, claveEmail, claveConexion);
    await apunte('sesion.fallo', 'denegado', p).run();
    fail(401, 'Email o contraseña incorrectos');
  }
  await borrarFallos(db, claveEmail);
  await abrirSesion(c, p.id);
  await apunte('sesion.entrada', 'ok', p).run();
  return reply<'postEntrar'>(c, { ok: true });
});

sesion.post('/salir', async (c) => {
  const token = getCookie(c, COOKIE_SESION);
  if (token) await borrarSesion(c.env.DB, await sha256(token));
  const u = c.get('viewer') ?? c.get('user');
  await sentenciaAuditoria(c.env.DB, {
    organizacion_id: u.organizacion_id,
    usuario_id: u.id,
    accion: 'sesion.salida',
    objeto: `usuario:${u.id}`,
    correlacion: c.get('correlacion') ?? '',
  }).run();
  deleteCookie(c, COOKIE_SESION, { path: '/' });
  deleteCookie(c, COOKIE_VER_COMO, { path: '/' });
  deleteCookie(c, COOKIE_ORGANIZACION, { path: '/' });
  return reply<'postSalir'>(c, { ok: true });
});

/** Un administrador pasa a ver el programa como otra persona, sin poder cambiar nada. Sirve para revisar permisos. */
sesion.post('/ver-como', async (c) => {
  const admin = c.get('viewer') ?? c.get('user');
  if (admin.rol !== 'administrador') fail(403, 'Solo para administradores');
  const id = Number((await readBody<{ usuario_id: number }>(c)).usuario_id);
  const otra = Number.isInteger(id) && id !== admin.id ? await personaActiva(c.env.DB, id) : null;
  if (!otra || otra.tecnica || !(await relacionadaCon(c.env.DB, otra.id, admin.administra)))
    fail(400, 'Elige otra persona activa de una organización que administres');
  ponerCookieVerComo(c, id);
  return reply<'postVerComo'>(c, { ok: true });
});

sesion.delete('/ver-como', (c) => {
  deleteCookie(c, COOKIE_VER_COMO, { path: '/' });
  return reply<'deleteVerComo'>(c, { ok: true });
});
