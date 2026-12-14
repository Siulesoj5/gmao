/**
 * Roles, especialidades y permisos. Es la única fuente de verdad de quién puede qué: el servidor lo comprueba en cada
 * ruta y la pantalla recibe la lista de permisos de la persona en `/api/yo` para enseñar o no cada cosa.
 *
 * Cada persona tiene un rol (lo que puede hacer) y, si es técnico u operador, una especialidad (de qué trabajos se
 * encarga), que sirve para repartir las órdenes de trabajo.
 */

export const ROLES = ['administrador', 'responsable', 'tecnico', 'operador', 'consulta'] as const;
export type Rol = (typeof ROLES)[number];

export const ROL_NOMBRES: Record<Rol, string> = {
  administrador: 'Administrador',
  responsable: 'Responsable de mantenimiento',
  tecnico: 'Técnico de mantenimiento',
  operador: 'Operador de máquina',
  consulta: 'Solo consulta',
};

export const ESPECIALIDADES = [
  'mecanica',
  'electrica',
  'automatizacion',
  'neumatica_hidraulica',
  'lubricacion',
  'general',
] as const;
export type Especialidad = (typeof ESPECIALIDADES)[number];

export const PERMISOS = [
  'usuarios.gestionar',
  'ajustes.gestionar',
  'activos.ver',
  'activos.editar',
  'uso.registrar',
  'ordenes.ver_todas',
  'ordenes.avisar',
  'ordenes.planificar',
  'ordenes.ejecutar',
  'preventivo.ver',
  'preventivo.gestionar',
  'taxonomia.ver',
  'indicadores.ver',
] as const;
export type Permiso = (typeof PERMISOS)[number];

/**
 * - Administrador: todo, y además gestiona personas y ajustes.
 * - Responsable de mantenimiento: aprueba avisos, planifica y asigna órdenes, valida los cierres, gestiona activos y
 *   planes preventivos, y ve los indicadores.
 * - Técnico: ve todas las órdenes, ejecuta las que tiene asignadas y las cierra con la taxonomía; puede avisar.
 * - Operador de máquina (por ejemplo, profesorado o alumnado del taller): avisa de averías y registra el uso.
 *   Solo ve sus propios avisos.
 * - Solo consulta (dirección, auditoría, tutoría): lo ve todo, no cambia nada.
 */
const MATRIZ: Record<Rol, readonly Permiso[]> = {
  administrador: PERMISOS,
  responsable: [
    'activos.ver',
    'activos.editar',
    'uso.registrar',
    'ordenes.ver_todas',
    'ordenes.avisar',
    'ordenes.planificar',
    'ordenes.ejecutar',
    'preventivo.ver',
    'preventivo.gestionar',
    'taxonomia.ver',
    'indicadores.ver',
  ],
  tecnico: [
    'activos.ver',
    'uso.registrar',
    'ordenes.ver_todas',
    'ordenes.avisar',
    'ordenes.ejecutar',
    'preventivo.ver',
    'taxonomia.ver',
    'indicadores.ver',
  ],
  operador: ['activos.ver', 'uso.registrar', 'ordenes.avisar', 'taxonomia.ver'],
  consulta: ['activos.ver', 'ordenes.ver_todas', 'preventivo.ver', 'taxonomia.ver', 'indicadores.ver'],
};

export const permisosDe = (rol: Rol): Permiso[] => [...MATRIZ[rol]];

export const puede = (rol: Rol, permiso: Permiso): boolean => MATRIZ[rol].includes(permiso);

export const esRol = (v: unknown): v is Rol => typeof v === 'string' && (ROLES as readonly string[]).includes(v);

export const esEspecialidad = (v: unknown): v is Especialidad =>
  typeof v === 'string' && (ESPECIALIDADES as readonly string[]).includes(v);
