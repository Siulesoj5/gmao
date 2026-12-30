import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, tiene } from '../../../shared/acceso.ts';
import { type OpResponse, reply } from '../../../shared/contract.ts';
import type { SessionUser } from '../../../shared/user.ts';
import type { Permiso } from '../../usuarios/domain/roles.ts';
import { alertaCopias, type Apunte } from '../../copias/domain/estado.ts';

/**
 * La consola de administración: las partes de la administración que puede usar la persona, cada una con lo que puede
 * hacer en ella y un resumen contado solo en su ámbito (la organización en la que trabaja y las que administra o
 * audita). Lo que no puede usar no sale. La pantalla solo enseña: quien decide es cada ruta.
 */
export const consola = new Hono<AppEnv>();

interface Accion {
  clave: string;
  nombre: string;
  ruta: string;
}
interface Parte {
  clave: OpResponse<'getConsola'>['partes'][number]['clave'];
  nombre: string;
  descripcion: string;
  ruta: string;
  resumen: string;
  acciones: Accion[];
}

const ids = (l: readonly number[]) => l.map((x) => Math.trunc(Number(x)) || 0).join(', ') || '0';
const puede = (u: SessionUser, p: Permiso) => tiene(u, p);
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

consola.get('/', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const org = orgDe(u);
  const administra = u.administra;
  const audita = [...new Set([...u.audita, ...u.administra])];
  const contar = async (sql: string, ...binds: (string | number)[]) =>
    Number(
      (
        await db
          .prepare(sql)
          .bind(...binds)
          .first<{ n: number }>()
      )?.n ?? 0,
    );
  const partes: Parte[] = [];
  const accion = (ok: boolean, clave: string, nombre: string, ruta: string): Accion[] =>
    ok ? [{ clave, nombre, ruta }] : [];

  if (administra.length) {
    partes.push({
      clave: 'organizaciones',
      nombre: 'Organizaciones',
      descripcion: 'El árbol de organizaciones que administras: datos, estado, módulos y administradores.',
      ruta: '/administracion',
      resumen: plural(administra.length, 'organización administrada', 'organizaciones administradas'),
      acciones: [
        { clave: 'ver', nombre: 'Ver el árbol', ruta: '/administracion' },
        ...accion(true, 'crear', 'Añadir una organización dentro', '/administracion'),
        ...accion(true, 'restricciones', 'Restricciones por campo', '/restricciones'),
      ],
    });
  }
  if (puede(u, 'usuarios.gestionar') && org) {
    const personas = await contar(
      `SELECT COUNT(DISTINCT r.usuario_id) AS n FROM relaciones r JOIN usuarios x ON x.id = r.usuario_id
       WHERE r.organizacion_id = ? AND r.estado = 'activa' AND x.tecnica = 0 AND x.estado_cuenta <> 'baja'`,
      org,
    );
    const invitaciones = await contar(
      "SELECT COUNT(*) AS n FROM invitaciones WHERE organizacion_id = ? AND estado = 'pendiente'",
      org,
    ).catch(() => 0);
    partes.push({
      clave: 'identidades',
      nombre: 'Personas e invitaciones',
      descripcion: 'Quién entra en la organización en la que trabajas, con qué rol y hasta cuándo.',
      ruta: '/usuarios',
      resumen: `${plural(personas, 'persona', 'personas')}, ${plural(invitaciones, 'invitación pendiente', 'invitaciones pendientes')}`,
      acciones: [
        { clave: 'personas', nombre: 'Ver las personas', ruta: '/usuarios' },
        { clave: 'invitar', nombre: 'Invitar', ruta: '/invitaciones' },
        { clave: 'en_bloque', nombre: 'Suspender o reactivar en bloque', ruta: '/masivas' },
      ],
    });
    const roles = await contar('SELECT COUNT(*) AS n FROM roles_propios WHERE organizacion_id = ? AND activo = 1', org);
    partes.push({
      clave: 'roles',
      nombre: 'Roles propios',
      descripcion: 'Roles a partir de los del programa, con permisos añadidos o quitados.',
      ruta: '/roles',
      resumen: plural(roles, 'rol propio activo', 'roles propios activos'),
      acciones: [{ clave: 'roles', nombre: 'Ver y crear roles', ruta: '/roles' }],
    });
    const cuentas = await contar(
      `SELECT COUNT(DISTINCT r.usuario_id) AS n FROM relaciones r JOIN usuarios x ON x.id = r.usuario_id
       WHERE r.organizacion_id = ? AND r.estado = 'activa' AND x.tecnica = 1 AND x.activo = 1`,
      org,
    );
    const conectores = await contar(
      "SELECT COUNT(*) AS n FROM integraciones WHERE organizacion_id = ? AND estado = 'activa'",
      org,
    );
    partes.push({
      clave: 'integraciones',
      nombre: 'Integraciones',
      descripcion: 'Conectores con otros programas y las cuentas técnicas con las que entran, con su llave.',
      ruta: '/integraciones',
      resumen: `${plural(conectores, 'integración activa', 'integraciones activas')}, ${plural(cuentas, 'cuenta técnica activa', 'cuentas técnicas activas')}`,
      acciones: [
        { clave: 'conectores', nombre: 'Ver las integraciones', ruta: '/integraciones' },
        { clave: 'cuentas', nombre: 'Ver las cuentas técnicas', ruta: '/cuentas-tecnicas' },
      ],
    });
  }
  if (administra.length || puede(u, 'ajustes.gestionar')) {
    partes.push({
      clave: 'configuracion',
      nombre: 'Configuración',
      descripcion: 'Módulos y ajustes de cada organización, con versiones; y los ajustes de toda la instalación.',
      ruta: puede(u, 'ajustes.gestionar') ? '/configuracion' : '/administracion',
      resumen: puede(u, 'ajustes.gestionar')
        ? 'De la organización y de la instalación'
        : 'De las organizaciones que administras',
      acciones: [
        ...accion(administra.length > 0, 'modulos', 'Módulos y ajustes de una organización', '/administracion'),
        ...accion(puede(u, 'ajustes.gestionar'), 'instalacion', 'Ajustes de la instalación', '/configuracion'),
      ],
    });
  }
  if (audita.length) {
    const denegados = await contar(
      `SELECT COUNT(*) AS n FROM auditoria WHERE organizacion_id IN (${ids(audita)}) AND resultado <> 'ok'
         AND creado >= datetime('now', '-7 days')`,
    );
    partes.push({
      clave: 'auditoria',
      nombre: 'Auditoría',
      descripcion: 'Quién ha hecho qué, cuándo y por qué, con lo de antes y lo de después. No se cambia ni se borra.',
      ruta: '/administracion?pestana=auditoria',
      resumen: plural(denegados, 'intento denegado en 7 días', 'intentos denegados en 7 días'),
      acciones: [{ clave: 'ver', nombre: 'Ver la auditoría', ruta: '/administracion?pestana=auditoria' }],
    });
  }
  if (puede(u, 'ajustes.gestionar')) {
    const fallos = await contar(
      `SELECT COUNT(DISTINCT tarea) AS n FROM tareas_ejecuciones WHERE estado = 'error'
         AND inicio >= datetime('now', '-7 days')`,
    ).catch(() => 0);
    const { results: apuntes } = await c.env.DB.prepare(
      'SELECT operacion, resultado, detalle, creado FROM copias_registro ORDER BY id DESC LIMIT 50',
    ).all<Apunte>();
    const alerta = alertaCopias(apuntes, new Date());
    partes.push({
      clave: 'copias',
      nombre: 'Copias y tareas automáticas',
      descripcion: 'Lo que el programa hace solo (copias, mediciones, avisos) y cuándo salió bien por última vez.',
      ruta: '/configuracion',
      resumen: [
        alerta,
        fallos
          ? plural(fallos, 'tarea con fallos en 7 días', 'tareas con fallos en 7 días')
          : alerta
            ? ''
            : 'Sin fallos en 7 días',
      ]
        .filter(Boolean)
        .join('. '),
      acciones: [
        { clave: 'copias', nombre: 'Ver las copias de seguridad', ruta: '/configuracion' },
        { clave: 'tareas', nombre: 'Ver las tareas automáticas', ruta: '/configuracion' },
      ],
    });
  }
  if (administra.length) {
    const pendientes = await contar(
      `SELECT COUNT(*) AS n FROM accesos_soporte WHERE organizacion_id IN (${ids(administra)}) AND estado = 'solicitado'`,
    );
    partes.push({
      clave: 'soporte',
      nombre: 'Soporte',
      descripcion: 'Quién del soporte pide entrar en tus organizaciones, para qué y por cuánto tiempo.',
      ruta: '/administracion',
      resumen: plural(pendientes, 'solicitud por resolver', 'solicitudes por resolver'),
      acciones: [{ clave: 'resolver', nombre: 'Resolver solicitudes', ruta: '/administracion' }],
    });
    partes.push({
      clave: 'derechos',
      nombre: 'Derecho de uso',
      descripcion: puede(u, 'derechos.gestionar')
        ? 'Modalidad, vigencia, módulos y cuotas de cada organización.'
        : 'Lo que tus organizaciones pueden usar y sus cuotas (lo cambia la organización central).',
      ruta: '/administracion',
      resumen: puede(u, 'derechos.gestionar') ? 'Se puede cambiar' : 'Solo lectura',
      acciones: [
        { clave: 'ver', nombre: 'Ver el derecho y el consumo', ruta: '/administracion' },
        ...accion(puede(u, 'derechos.gestionar'), 'cambiar', 'Cambiar el derecho y las cuotas', '/administracion'),
      ],
    });
  }
  return reply<'getConsola'>(c, { organizacion: u.org?.nombre ?? null, partes });
});
