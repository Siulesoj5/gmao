import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso } from '../../../shared/acceso.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { oneOf, param, text } from '../../../shared/http.ts';
import { comprobarCambio, llevaEspecialidad } from '../domain/cambios.ts';
import { checkEmail, checkPassword } from '../domain/credenciales.ts';
import { ESPECIALIDADES, type Especialidad, esRol, ROLES, type Rol } from '../domain/roles.ts';
import { actualizarPersona, buscarPersona, crearPersona, listarPersonas } from './d1-repo.ts';

/** Gestión de personas: solo administradores. Se monta en /api/usuarios. */
export const usuarios = new Hono<AppEnv>();
usuarios.use('*', conPermiso('usuarios.gestionar'));

const especialidadPara = (rol: Rol, valor: unknown): Especialidad | '' =>
  llevaEspecialidad(rol) ? oneOf(valor ?? 'general', ESPECIALIDADES, 'Especialidad') : '';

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
    especialidad: especialidadPara(rol, b.especialidad),
    contrasenaTemporal: true,
  });
  return reply<'postUsuarios'>(c, { id }, 201);
});

usuarios.patch('/:id', async (c) => {
  const id = param(c);
  const actual = (await buscarPersona(c.env.DB, id)) ?? fail(404, 'Esa persona no existe');
  const b = await readOpBody<'patchUsuariosById'>(c);
  const rol = b.rol === undefined ? undefined : esRol(b.rol) ? b.rol : fail(400, 'Rol no válido');
  const activo = b.activo === undefined ? undefined : Boolean(b.activo);
  comprobarCambio({ rol, activo }, { propio: id === c.get('user').id });
  const cols: Record<string, string | number> = {};
  if (b.nombre !== undefined) cols.nombre = text(b.nombre, 'el nombre', 100);
  if (rol !== undefined) cols.rol = rol;
  if (activo !== undefined) cols.activo = activo ? 1 : 0;
  const rolFinal = rol ?? actual.rol;
  if (b.especialidad !== undefined || rol !== undefined) {
    cols.especialidad = especialidadPara(rolFinal, b.especialidad ?? (actual.especialidad || undefined));
  }
  await actualizarPersona(c.env.DB, id, cols);
  return reply<'patchUsuariosById'>(c, { ok: true });
});
