import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso } from '../../../shared/acceso.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { oneOf, optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import { comprobarEspecialidad } from '../../maestros/infra/http.ts';
import { comprobarCambio, llevaEspecialidad } from '../domain/cambios.ts';
import { checkEmail, checkPassword } from '../domain/credenciales.ts';
import { type Especialidad, esRol, ROLES, type Rol } from '../domain/roles.ts';
import { actualizarPersona, buscarPersona, crearPersona, listarPersonas, ponerContrasenaTemporal } from './d1-repo.ts';

/** Gestión de personas y sus parámetros: solo administradores. Se monta en /api/usuarios. */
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

usuarios.get('/', async (c) => reply<'getUsuarios'>(c, await listarPersonas(c.env.DB)));

/** Alta con contraseña temporal: la persona la cambia la primera vez que entra. */
usuarios.post('/', async (c) => {
  const b = await readOpBody<'postUsuarios'>(c);
  const rol = oneOf(b.rol, ROLES, 'Rol');
  const id = await crearPersona(c.env.DB, {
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
  const actual = (await buscarPersona(db, id)) ?? fail(404, 'Esa persona no existe');
  const b = await readOpBody<'patchUsuariosById'>(c);
  const rol = b.rol === undefined ? undefined : esRol(b.rol) ? b.rol : fail(400, 'Rol no válido');
  const activo = b.activo === undefined ? undefined : Boolean(b.activo);
  comprobarCambio({ rol, activo }, { propio: id === c.get('user').id });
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
  await actualizarPersona(db, id, cols);
  return reply<'patchUsuariosById'>(c, { ok: true });
});

/** Contraseña temporal puesta por el administrador (por ejemplo, si se ha olvidado). */
usuarios.post('/:id/contrasena', async (c) => {
  const id = param(c);
  if (!(await buscarPersona(c.env.DB, id))) fail(404, 'Esa persona no existe');
  if (id === c.get('user').id) fail(400, 'Tu propia contraseña se cambia desde tu cuenta');
  const b = await readOpBody<'postUsuariosByIdContrasena'>(c);
  await ponerContrasenaTemporal(c.env.DB, id, checkPassword(b.password));
  return reply<'postUsuariosByIdContrasena'>(c, { ok: true });
});
