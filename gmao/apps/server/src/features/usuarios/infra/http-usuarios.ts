import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, filtroActivos, orgDe, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  isoDate,
  nowStamp,
  optionalDate,
  oneOf,
  optionalNumber,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { dentroDe } from '../../organizaciones/domain/arbol.ts';
import { comprobarEspecialidad } from '../../maestros/infra/http.ts';
import { comprobarCambio, llevaEspecialidad } from '../domain/cambios.ts';
import { checkEmail, checkPassword } from '../domain/credenciales.ts';
import { type Especialidad, esPermiso, esRol, ROLES, type Rol } from '../domain/roles.ts';
import { actualizarPersona, buscarPersona, crearPersona, listarPersonas, ponerContrasenaTemporal } from './d1-repo.ts';

/**
 * Gestión de las personas de la organización en la que se trabaja y de sus parámetros, habilitaciones, permisos
 * propios y máquinas: quien tiene `usuarios.gestionar` allí. Se monta en /api/usuarios.
 */
export const usuarios = new Hono<AppEnv>();
usuarios.use('*', conPermiso('usuarios.gestionar'));

/** La especialidad sale de la tabla maestra; si el rol no lleva, se queda vacía. Por defecto, «general». */
async function especialidadPara(db: D1Database, rol: Rol, valor: unknown): Promise<Especialidad> {
  if (!llevaEspecialidad(rol)) return '';
  return (await comprobarEspecialidad(db, valor ?? 'general')) || 'general';
}

/** Teléfono, puesto, coste por hora, horas por semana (para el plan) y notas: los parámetros de cada persona. */
const parametros = (b: Record<string, unknown>) => ({
  telefono: optionalText(b.telefono, 40),
  puesto: optionalText(b.puesto, 120),
  coste_hora: optionalNumber(b.coste_hora, 'Coste por hora', 0, 1000),
  horas_semana: optionalNumber(b.horas_semana, 'Horas por semana', 0, 80) ?? 40,
  notas: optionalText(b.notas, 2000),
});

usuarios.get('/', async (c) => reply<'getUsuarios'>(c, await listarPersonas(c.env.DB, orgDe(c.get('user')))));

/**
 * La organización a la que se pasa a una persona tiene que ser la actual o una que cuelgue de ella (no se puede
 * mandar a alguien a una organización que no se administra).
 */
async function comprobarOrganizacionDestino(db: D1Database, u: SessionUser, destino: number): Promise<void> {
  const { results } = await db
    .prepare('SELECT id, padre_id FROM organizaciones')
    .all<{ id: number; padre_id: number | null }>();
  if (!results.some((o) => o.id === destino) || !dentroDe(results, destino, orgDe(u)))
    fail(400, 'Solo se puede pasar a la organización actual o a una de las que cuelgan de ella');
}

/** Alta con contraseña temporal: la persona la cambia la primera vez que entra. */
usuarios.post('/', async (c) => {
  const b = await readOpBody<'postUsuarios'>(c);
  const rol = oneOf(b.rol, ROLES, 'Rol');
  const id = await crearPersona(c.env.DB, {
    organizacion_id: orgDe(c.get('user')),
    nombre: text(b.nombre, 'el nombre', 100),
    email: checkEmail(b.email),
    password: checkPassword(b.password),
    rol,
    especialidad: await especialidadPara(c.env.DB, rol, b.especialidad),
    contrasenaTemporal: true,
    ...parametros(b),
  });
  return reply<'postUsuarios'>(c, { id }, 201);
});

usuarios.patch('/:id', async (c) => {
  const id = param(c);
  const db = c.env.DB;
  const u = c.get('user');
  const actual = (await buscarPersona(db, id, orgDe(u))) ?? fail(404, 'Esa persona no existe');
  const b = await readOpBody<'patchUsuariosById'>(c);
  const rol = b.rol === undefined ? undefined : esRol(b.rol) ? b.rol : fail(400, 'Rol no válido');
  const activo = b.activo === undefined ? undefined : Boolean(b.activo);
  comprobarCambio({ rol, activo }, { propio: id === u.id });
  const cols: Record<string, string | number | null> = {};
  if (b.nombre !== undefined) cols.nombre = text(b.nombre, 'el nombre', 100);
  if (b.email !== undefined) {
    const email = checkEmail(b.email);
    if (await db.prepare('SELECT 1 FROM usuarios WHERE lower(email) = ? AND id != ?').bind(email, id).first()) {
      fail(409, 'Ya hay una persona con ese email');
    }
    cols.email = email;
  }
  if (rol !== undefined) cols.rol = rol;
  if (activo !== undefined) cols.activo = activo ? 1 : 0;
  const rolFinal = rol ?? actual.rol;
  if (b.especialidad !== undefined || rol !== undefined) {
    cols.especialidad = await especialidadPara(db, rolFinal, b.especialidad ?? (actual.especialidad || undefined));
  }
  const p = parametros(b);
  for (const k of ['telefono', 'puesto', 'coste_hora', 'horas_semana', 'notas'] as const)
    if (b[k] !== undefined) cols[k] = p[k];
  if (b.organizacion_id !== undefined && b.organizacion_id !== actual.organizacion_id) {
    if (id === u.id) fail(400, 'No puedes cambiarte a ti mismo de organización');
    const destino = Number(b.organizacion_id);
    await comprobarOrganizacionDestino(db, u, destino);
    cols.organizacion_id = destino;
  }
  await actualizarPersona(db, id, cols);
  return reply<'patchUsuariosById'>(c, { ok: true });
});

/** Contraseña temporal puesta por el administrador (por ejemplo, si se ha olvidado). */
usuarios.post('/:id/contrasena', async (c) => {
  const id = param(c);
  if (!(await buscarPersona(c.env.DB, id, orgDe(c.get('user'))))) fail(404, 'Esa persona no existe');
  if (id === c.get('user').id) fail(400, 'Tu propia contraseña se cambia desde tu cuenta');
  const b = await readOpBody<'postUsuariosByIdContrasena'>(c);
  await ponerContrasenaTemporal(c.env.DB, id, checkPassword(b.password));
  return reply<'postUsuariosByIdContrasena'>(c, { ok: true });
});

type Accesos = OpResponse<'getUsuariosByIdAccesos'>;

/** Las habilitaciones, los permisos propios y las máquinas a las que está limitada una persona. */
usuarios.get('/:id/accesos', async (c) => {
  const db = c.env.DB;
  const ahora = nowStamp();
  const p = (await buscarPersona(db, param(c), orgDe(c.get('user')))) ?? fail(404, 'Esa persona no existe');
  const [habilitaciones, permisos, activos] = await db.batch([
    db
      .prepare(
        `SELECT h.tipo, t.nombre, h.caduca FROM usuario_habilitaciones h JOIN tipos_habilitacion t ON t.codigo = h.tipo
         WHERE h.usuario_id = ? ORDER BY t.nombre`,
      )
      .bind(p.id),
    db
      .prepare('SELECT permiso, concedido, hasta, motivo FROM usuario_permisos WHERE usuario_id = ? ORDER BY permiso')
      .bind(p.id),
    db
      .prepare(
        `SELECT a.id, a.codigo, a.nombre FROM usuario_activos x JOIN activos a ON a.id = x.activo_id
         WHERE x.usuario_id = ? ORDER BY a.codigo`,
      )
      .bind(p.id),
  ]);
  return reply<'getUsuariosByIdAccesos'>(c, {
    habilitaciones: (habilitaciones?.results ?? []) as Accesos['habilitaciones'],
    permisos: (
      (permisos?.results ?? []) as { permiso: string; concedido: number; hasta: string | null; motivo: string }[]
    )
      .filter((x) => esPermiso(x.permiso))
      .map((x) => ({
        permiso: x.permiso as Accesos['permisos'][number]['permiso'],
        concedido: x.concedido === 1,
        hasta: x.hasta,
        motivo: x.motivo,
        vigente: !x.hasta || x.hasta > ahora,
      })),
    activos: (activos?.results ?? []) as Accesos['activos'],
  });
});

/** Las habilitaciones de la persona, con su caducidad (sustituye a las que tenía). */
usuarios.put('/:id/habilitaciones', async (c) => {
  const db = c.env.DB;
  const p = (await buscarPersona(db, param(c), orgDe(c.get('user')))) ?? fail(404, 'Esa persona no existe');
  const b = await readOpBody<'putUsuariosByIdHabilitaciones'>(c);
  if (!Array.isArray(b.habilitaciones)) fail(400, 'Falta la lista de habilitaciones');
  const filas = b.habilitaciones.map((h) => ({
    tipo: text(h?.tipo, 'el tipo de habilitación', 20),
    caduca: optionalDate(h?.caduca, 'Caducidad'),
  }));
  for (const h of filas) {
    if (!(await db.prepare('SELECT 1 FROM tipos_habilitacion WHERE codigo = ? AND activo = 1').bind(h.tipo).first()))
      fail(400, `La habilitación ${h.tipo} no existe`);
  }
  await db.batch([
    db.prepare('DELETE FROM usuario_habilitaciones WHERE usuario_id = ?').bind(p.id),
    ...filas.map((h) =>
      db
        .prepare(
          `INSERT INTO usuario_habilitaciones (usuario_id, tipo, caduca) VALUES (?, ?, ?)
           ON CONFLICT (usuario_id, tipo) DO UPDATE SET caduca = excluded.caduca`,
        )
        .bind(p.id, h.tipo, h.caduca),
    ),
  ]);
  return reply<'putUsuariosByIdHabilitaciones'>(c, { ok: true });
});

/** Un momento de caducidad: «AAAA-MM-DD» (vale hasta el final de ese día, UTC) o «AAAA-MM-DD HH:MM:SS» (UTC). */
function caducidad(v: unknown): string | null {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(v) && !Number.isNaN(Date.parse(v)))
    return `${v.replace('T', ' ').slice(0, 16)}${v.length > 16 ? v.slice(16, 19) : ':00'}`;
  const d = isoDate(v);
  if (d) return `${d} 23:59:59`;
  return fail(400, 'Caducidad: fecha no válida');
}

/**
 * Permisos propios: además de los de su rol (concedido) o prohibidos (no concedido; una prohibición prevalece sobre
 * cualquier otra vía). Una concesión puede ser temporal (`hasta`, con un motivo): al caducar deja de valer sin tocar
 * el rol. Solo se conceden permisos que tiene quien los da, y nadie se los cambia a sí mismo. Cambiar privilegios
 * queda en la auditoría y avisa a quien administra la organización.
 */
usuarios.put('/:id/permisos', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const p = (await buscarPersona(db, param(c), orgDe(u))) ?? fail(404, 'Esa persona no existe');
  if (p.id === u.id) fail(400, 'No puedes cambiar tus propios permisos');
  const b = await readOpBody<'putUsuariosByIdPermisos'>(c);
  if (!Array.isArray(b.permisos)) fail(400, 'Falta la lista de permisos');
  const ahora = nowStamp();
  const filas = b.permisos.map((x) => {
    if (!esPermiso(x?.permiso)) fail(400, 'Permiso no válido');
    const hasta = caducidad(x.hasta);
    const motivo = optionalText(x.motivo, 300);
    if (hasta !== null && hasta <= ahora) fail(400, 'La caducidad tiene que ser futura');
    if (hasta !== null && !motivo) fail(400, `Un permiso temporal necesita un motivo («${x.permiso}»)`);
    return { permiso: x.permiso, concedido: x.concedido === true, hasta, motivo };
  });
  for (const x of filas)
    if (x.concedido && !tiene(u, x.permiso)) fail(403, `No puedes conceder «${x.permiso}»: tú no lo tienes`);
  await db.batch([
    db.prepare('DELETE FROM usuario_permisos WHERE usuario_id = ?').bind(p.id),
    ...filas.map((x) =>
      db
        .prepare(
          `INSERT INTO usuario_permisos (usuario_id, permiso, concedido, hasta, motivo, concedido_por)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT (usuario_id, permiso) DO UPDATE SET concedido = excluded.concedido, hasta = excluded.hasta,
             motivo = excluded.motivo, concedido_por = excluded.concedido_por`,
        )
        .bind(p.id, x.permiso, x.concedido ? 1 : 0, x.hasta, x.motivo, u.id),
    ),
    auditar(c, {
      accion: 'usuario.permisos',
      objeto: `usuario:${p.id}`,
      detalle: `Persona ${p.id}: ${
        filas.map((x) => `${x.concedido ? '+' : '-'}${x.permiso}${x.hasta ? ` hasta ${x.hasta}` : ''}`).join(' ') ||
        'sin permisos propios'
      }`,
      motivo: filas
        .map((x) => x.motivo)
        .filter(Boolean)
        .join('; '),
    }),
    ...sentenciasNotificar(db, {
      para: 'organizaciones.gestionar',
      tipo: 'alarma',
      texto: `${u.nombre} ha cambiado los permisos propios de ${p.nombre}`,
      enlace: '/usuarios',
      organizacion: orgDe(u),
      salvo: u.id,
    }),
  ]);
  return reply<'putUsuariosByIdPermisos'>(c, { ok: true });
});

/** Cierra todas las sesiones abiertas de una persona (por ejemplo, si ha perdido el móvil). Queda en la auditoría. */
usuarios.post('/:id/cerrar-sesiones', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const p = (await buscarPersona(db, param(c), orgDe(u))) ?? fail(404, 'Esa persona no existe');
  const [borradas] = await db.batch([
    db.prepare('DELETE FROM sesiones WHERE usuario_id = ?').bind(p.id),
    auditar(c, { accion: 'usuario.sesiones_cerradas', modulo: 'sesion', objeto: `usuario:${p.id}` }),
  ]);
  return reply<'postUsuariosByIdCerrarSesiones'>(c, { ok: true, cerradas: Number(borradas?.meta.changes ?? 0) });
});

/** Permisos por activo: las máquinas con las que trabaja la persona. Lista vacía: todas las de la organización. */
usuarios.put('/:id/activos', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const p = (await buscarPersona(db, param(c), orgDe(u))) ?? fail(404, 'Esa persona no existe');
  const b = await readOpBody<'putUsuariosByIdActivos'>(c);
  if (!Array.isArray(b.activos)) fail(400, 'Falta la lista de máquinas');
  const ids = [...new Set(b.activos.map(Number))];
  if (ids.some((n) => !Number.isInteger(n) || n <= 0) || ids.length > 500) fail(400, 'Máquinas no válidas');
  if (ids.length) {
    const { results } = await db
      .prepare(`SELECT a.id FROM activos a WHERE a.id IN (${ids.map(() => '?').join(', ')}) AND ${filtroActivos(u)}`)
      .bind(...ids)
      .all();
    if (results.length !== ids.length) fail(400, 'Alguna máquina no existe');
  }
  await db.batch([
    db.prepare('DELETE FROM usuario_activos WHERE usuario_id = ?').bind(p.id),
    ...ids.map((a) => db.prepare('INSERT INTO usuario_activos (usuario_id, activo_id) VALUES (?, ?)').bind(p.id, a)),
    auditar(c, {
      objeto: `usuario:${p.id}`,
      accion: 'usuario.activos',
      detalle: `Persona ${p.id}: ${ids.length ? ids.join(', ') : 'todas las máquinas'}`,
    }),
  ]);
  return reply<'putUsuariosByIdActivos'>(c, { ok: true });
});
