import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { flag, nowStamp, oneOf, optionalText, text } from '../../../shared/http.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { cadena } from '../../organizaciones/domain/arbol.ts';
import {
  comprobarAjustesRol,
  PERMISOS,
  PERMISOS_CENTRALES,
  type Permiso,
  permisosDe,
  permisosDeRolPropio,
  PLANTILLAS,
  ROL_NOMBRES,
  type Rol,
} from '../../usuarios/domain/roles.ts';

/**
 * Roles propios de cada organización (ADR 0030). Un rol propio parte de una plantilla (uno de los roles del programa)
 * y le añade o le quita permisos. Lo crea quien gestiona las personas de la organización, lo ven y lo usan ella y las
 * de debajo, y solo se cambia en la organización donde se creó: así cambiar el de una no cambia ni la plantilla ni el
 * de otra. Nadie añade a un rol un permiso que no tiene.
 */
export const roles = new Hono<AppEnv>();

interface FilaRol {
  id: number;
  organizacion_id: number;
  organizacion: string;
  nombre: string;
  plantilla: Rol;
  descripcion: string;
  activo: number;
  actualizado: string;
  ajustes: string | null;
  personas: number;
}

const separar = (ajustes: string | null) => {
  const cambios = (ajustes ?? '').split(',').filter(Boolean);
  const de = (signo: string) => PERMISOS.filter((p) => cambios.includes(signo + p));
  return { anadidos: de('+'), quitados: de('-') };
};

/** Los roles propios que se ven desde la organización: los suyos y los de las de encima. */
export async function rolesVisibles(db: D1Database, org: number): Promise<FilaRol[]> {
  const { results: orgs } = await db
    .prepare('SELECT id, padre_id FROM organizaciones')
    .all<{ id: number; padre_id: number | null }>();
  const ids = cadena(orgs, org).map((o) => o.id);
  if (!ids.length) return [];
  const { results } = await db
    .prepare(
      `SELECT r.id, r.organizacion_id, o.nombre AS organizacion, r.nombre, r.plantilla, r.descripcion, r.activo,
         r.actualizado,
         (SELECT group_concat(CASE a.concedido WHEN 1 THEN '+' ELSE '-' END || a.permiso)
            FROM rol_propio_permisos a WHERE a.rol_id = r.id) AS ajustes,
         (SELECT COUNT(*) FROM relaciones x WHERE x.rol_propio_id = r.id AND x.estado = 'activa') AS personas
       FROM roles_propios r JOIN organizaciones o ON o.id = r.organizacion_id
       WHERE r.organizacion_id IN (${ids.map(() => '?').join(', ')})
       ORDER BY r.nombre`,
    )
    .bind(...ids)
    .all<FilaRol>();
  return results;
}

/** Lo que da el rol y no tiene quien lo da (los centrales no cuentan: solo valen desde la central). */
const queFalta = (u: Pick<SessionUser, 'permisos'>, permisos: readonly Permiso[]) =>
  permisos.find((p) => !PERMISOS_CENTRALES.includes(p) && !tiene(u, p));

/**
 * Un rol propio que se puede dar a una persona de la organización en la que se trabaja: activo, visible desde ella y
 * sin nada que quien lo da no tenga.
 */
export async function rolPropioAsignable(
  db: D1Database,
  u: SessionUser,
  id: number,
): Promise<{ id: number; plantilla: Rol; nombre: string }> {
  const r = (await rolesVisibles(db, orgDe(u))).find((x) => x.id === id) ?? fail(404, 'Ese rol propio no existe');
  if (!r.activo) fail(409, `El rol «${r.nombre}» está desactivado`);
  const falta = queFalta(u, permisosDeRolPropio(r.plantilla, separar(r.ajustes)));
  if (falta) fail(403, `No puedes dar ese rol: incluye «${falta}» y tú no lo tienes aquí`);
  return { id: r.id, plantilla: r.plantilla, nombre: r.nombre };
}

const texto = (a: { anadidos: readonly Permiso[]; quitados: readonly Permiso[] }) =>
  [...a.anadidos.map((p) => `+${p}`), ...a.quitados.map((p) => `-${p}`)].join(' ') || 'como la plantilla';

roles.get('/', async (c) => {
  requirePermiso(c, 'usuarios.gestionar');
  const org = orgDe(c.get('user'));
  const filas = await rolesVisibles(c.env.DB, org);
  return reply<'getRoles'>(c, {
    plantillas: PLANTILLAS.map((rol) => ({ rol, nombre: ROL_NOMBRES[rol], permisos: permisosDe(rol) })),
    permisos: [...PERMISOS],
    centrales: [...PERMISOS_CENTRALES],
    roles: filas.map((r) => {
      const a = separar(r.ajustes);
      return {
        id: r.id,
        nombre: r.nombre,
        plantilla: r.plantilla,
        descripcion: r.descripcion,
        activo: Boolean(r.activo),
        organizacion_id: r.organizacion_id,
        organizacion: r.organizacion,
        heredado: r.organizacion_id !== org,
        anadidos: a.anadidos,
        quitados: a.quitados,
        permisos: permisosDeRolPropio(r.plantilla, a),
        personas: r.personas,
        actualizado: r.actualizado,
      };
    }),
  });
});

/** Comprueba nombre, plantilla y cambios, y que quien lo crea o cambia tenga todo lo que el rol da. */
function comprobarRol(u: SessionUser, plantilla: Rol, cambios: unknown) {
  if (!Array.isArray(cambios)) fail(400, 'Faltan los cambios sobre la plantilla (puede ser una lista vacía)');
  const a = comprobarAjustesRol(plantilla, cambios as { permiso: unknown; concedido: unknown }[]);
  const falta = queFalta(u, a.anadidos);
  if (falta) fail(403, `No puedes añadir «${falta}»: tú no lo tienes aquí`);
  return a;
}

const guardarCambios = (db: D1Database, id: number, a: ReturnType<typeof comprobarRol>) => [
  db.prepare('DELETE FROM rol_propio_permisos WHERE rol_id = ?').bind(id),
  ...[...a.anadidos.map((p) => [p, 1] as const), ...a.quitados.map((p) => [p, 0] as const)].map(([p, v]) =>
    db.prepare('INSERT INTO rol_propio_permisos (rol_id, permiso, concedido) VALUES (?, ?, ?)').bind(id, p, v),
  ),
];

async function nombreLibre(db: D1Database, org: number, nombre: string, salvo = 0) {
  if (
    await db
      .prepare('SELECT 1 FROM roles_propios WHERE organizacion_id = ? AND lower(nombre) = lower(?) AND id <> ?')
      .bind(org, nombre, salvo)
      .first()
  )
    fail(409, `Ya hay un rol «${nombre}» en esta organización`);
  if (Object.values(ROL_NOMBRES).some((n) => n.toLowerCase() === nombre.toLowerCase()))
    fail(409, `«${nombre}» es el nombre de un rol del programa: elige otro`);
}

roles.post('/', async (c) => {
  requirePermiso(c, 'usuarios.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postRoles'>(c);
  const nombre = text(b.nombre, 'el nombre', 60);
  const plantilla = oneOf(b.plantilla, PLANTILLAS, 'La plantilla');
  const a = comprobarRol(u, plantilla, b.cambios);
  await nombreLibre(db, org, nombre);
  const fila = await db
    .prepare(
      `INSERT INTO roles_propios (organizacion_id, nombre, plantilla, descripcion, creado_por) VALUES (?, ?, ?, ?, ?)
       RETURNING id`,
    )
    .bind(org, nombre, plantilla, optionalText(b.descripcion, 300), u.id)
    .first<{ id: number }>();
  const id = fila!.id;
  await db.batch([
    ...guardarCambios(db, id, a),
    auditar(c, {
      accion: 'rol.creado',
      modulo: 'usuarios',
      objeto: `rol:${id}`,
      detalle: `«${nombre}» desde ${ROL_NOMBRES[plantilla]}: ${texto(a)}`,
    }),
  ]);
  return reply<'postRoles'>(c, { id }, 201);
});

/** Un rol propio de la organización en la que se trabaja (los de las de encima se cambian allí). */
async function rolDeAqui(c: Context<AppEnv>) {
  requirePermiso(c, 'usuarios.gestionar');
  const id = Number(c.req.param('id'));
  const org = orgDe(c.get('user'));
  const r = (await rolesVisibles(c.env.DB, org)).find((x) => x.id === id) ?? fail(404, 'Ese rol propio no existe');
  if (r.organizacion_id !== org) fail(403, `Este rol es de «${r.organizacion}»: se cambia allí`);
  return r;
}

roles.put('/:id', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const r = await rolDeAqui(c);
  const b = await readOpBody<'putRolesById'>(c);
  const nombre = b.nombre === undefined ? r.nombre : text(b.nombre, 'el nombre', 60);
  if (nombre !== r.nombre) await nombreLibre(db, r.organizacion_id, nombre, r.id);
  const antes = separar(r.ajustes);
  const a = b.cambios === undefined ? antes : comprobarRol(u, r.plantilla, b.cambios);
  const activo = b.activo === undefined ? r.activo : flag(b.activo, true);
  const motivo = optionalText(b.motivo, 300);
  // Quitar permisos o desactivar un rol que alguien usa cambia lo que puede hacer: hay que decir por qué.
  const reduce =
    a.quitados.some((p) => !antes.quitados.includes(p)) || antes.anadidos.some((p) => !a.anadidos.includes(p));
  if (r.personas && (reduce || (r.activo && !activo)) && !motivo)
    fail(400, `Lo usan ${r.personas} personas y les cambia lo que pueden hacer: di el motivo`);
  const cambios: string[] = [];
  if (nombre !== r.nombre) cambios.push(`nombre «${r.nombre}» → «${nombre}»`);
  if (texto(a) !== texto(antes)) cambios.push(`permisos ${texto(antes)} → ${texto(a)}`);
  if (activo !== r.activo) cambios.push(activo ? 'activado' : 'desactivado (quien lo tiene vuelve a la plantilla)');
  const descripcion = b.descripcion === undefined ? r.descripcion : optionalText(b.descripcion, 300);
  if (descripcion !== r.descripcion) cambios.push('descripción');
  if (!cambios.length) return reply<'putRolesById'>(c, { ok: true });
  await db.batch([
    db
      .prepare('UPDATE roles_propios SET nombre = ?, descripcion = ?, activo = ?, actualizado = ? WHERE id = ?')
      .bind(nombre, descripcion, activo, nowStamp(), r.id),
    ...(b.cambios === undefined ? [] : guardarCambios(db, r.id, a)),
    auditar(c, {
      accion: 'rol.cambiado',
      modulo: 'usuarios',
      objeto: `rol:${r.id}`,
      detalle: `«${r.nombre}»: ${cambios.join('; ')}`,
      motivo,
    }),
    ...(r.personas
      ? sentenciasNotificar(db, {
          para: 'usuarios.gestionar',
          tipo: 'alarma',
          texto: `${u.nombre} ha cambiado el rol «${nombre}», que tienen ${r.personas} personas`,
          enlace: '/roles',
          organizacion: r.organizacion_id,
          salvo: u.id,
        })
      : []),
  ]);
  return reply<'putRolesById'>(c, { ok: true });
});

roles.delete('/:id', async (c) => {
  const r = await rolDeAqui(c);
  if (r.personas) fail(409, `Lo tienen ${r.personas} personas: dales otro rol o desactívalo`);
  const db = c.env.DB;
  // Una relación que ya terminó puede apuntar a él: se queda sin rol propio (su historia está en la auditoría).
  await db.batch([
    db.prepare('UPDATE relaciones SET rol_propio_id = NULL WHERE rol_propio_id = ?').bind(r.id),
    db.prepare('DELETE FROM rol_propio_permisos WHERE rol_id = ?').bind(r.id),
    db.prepare('DELETE FROM roles_propios WHERE id = ?').bind(r.id),
    auditar(c, {
      accion: 'rol.borrado',
      modulo: 'usuarios',
      objeto: `rol:${r.id}`,
      detalle: `«${r.nombre}» (${ROL_NOMBRES[r.plantilla]}: ${texto(separar(r.ajustes))})`,
    }),
  ]);
  return reply<'deleteRolesById'>(c, { ok: true });
});
