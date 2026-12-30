import { fecha } from '#lib/ui/formato.ts';

/** Nombres de los roles y estado de las habilitaciones, para las pantallas de personal. */

export type Rol = 'administrador' | 'responsable' | 'tecnico' | 'operador' | 'consulta' | 'soporte' | 'plataforma';

/** « · no está del 1/8 al 15/8», para los selectores de a quién se asigna. */
export const noEsta = (a: { desde: string; hasta: string } | null): string =>
  a ? ` · no está del ${fecha(a.desde)} al ${fecha(a.hasta)}` : '';

/** Las mismas figuras que define el servidor (features/usuarios/domain/roles.ts), en el orden en que se agrupan. */
export const ROLES: Record<Rol, string> = {
  administrador: 'Administrador',
  responsable: 'Responsable de mantenimiento',
  tecnico: 'Técnico de mantenimiento',
  operador: 'Operador de máquina',
  consulta: 'Solo consulta',
  soporte: 'Soporte técnico (solo con acceso autorizado)',
  plataforma: 'Administración de la plataforma (sin ver datos de mantenimiento)',
};

/** Plural de cada rol para el nombre de su grupo en la lista. */
export const ROLES_PLURAL: Record<Rol, string> = {
  administrador: 'Administradores',
  responsable: 'Responsables de mantenimiento',
  tecnico: 'Técnicos de mantenimiento',
  operador: 'Operadores de máquina',
  consulta: 'Solo consulta',
  soporte: 'Soporte técnico',
  plataforma: 'Administración de la plataforma',
};

export const llevaEspecialidad = (r: Rol) => r === 'tecnico' || r === 'operador';

export type EstadoHabilitacion = 'vigente' | 'pronto' | 'caducada';

/** Días de aviso antes de que caduque una habilitación. */
export const AVISO_DIAS = 30;

/**
 * Si una habilitación vale: caducada si la fecha ya pasó (el mismo día de caducidad todavía vale), «pronto» si caduca
 * en los próximos 30 días y vigente en otro caso o si no caduca. Fechas en AAAA-MM-DD.
 */
export function estadoHabilitacion(caduca: string | null, hoy: string): EstadoHabilitacion {
  if (!caduca) return 'vigente';
  if (caduca < hoy) return 'caducada';
  const dias = (Date.parse(`${caduca}T00:00:00Z`) - Date.parse(`${hoy}T00:00:00Z`)) / 86_400_000;
  return dias <= AVISO_DIAS ? 'pronto' : 'vigente';
}

export const TONO_HABILITACION: Record<EstadoHabilitacion, string> = {
  vigente: 'bien',
  pronto: 'aviso',
  caducada: 'alerta',
};

/** Última conexión en corto: «hoy 9:12», «ayer 20:30» o «3 dic» (con el año si no es este). */
export function conexionCorta(s: string | null, ahora = new Date()): string {
  if (!s) return 'nunca';
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  const hora = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  const dia = (x: Date) => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
  if (dia(d) === dia(ahora)) return `hoy ${hora}`;
  const ayer = new Date(ahora);
  ayer.setDate(ayer.getDate() - 1);
  if (dia(d) === dia(ayer)) return `ayer ${hora}`;
  const texto = d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '');
  return d.getFullYear() === ahora.getFullYear() ? texto : `${texto} ${d.getFullYear()}`;
}

/**
 * Lo que hay que mandar para deshacer un cambio en la lista de personas. Al cambiar el rol, el servidor cambia también
 * la especialidad, así que se devuelven los dos.
 */
export const comoEstaba = (
  antes: { rol: Rol; especialidad: string; activo: 0 | 1 },
  cambios: { rol?: Rol; especialidad?: string; activo?: boolean },
): { rol?: Rol; especialidad?: string; activo?: boolean } => ({
  ...(cambios.rol === undefined ? {} : { rol: antes.rol }),
  ...((cambios.rol ?? cambios.especialidad) === undefined || !antes.especialidad
    ? {}
    : { especialidad: antes.especialidad }),
  ...(cambios.activo === undefined ? {} : { activo: Boolean(antes.activo) }),
});
