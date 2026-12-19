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

/**
 * Especialidades: son una tabla maestra (`especialidades`) que el administrador amplía desde la web. Estas son las que
 * trae la migración 0008.
 */
export const ESPECIALIDADES_BASE = [
  'mecanica',
  'electrica',
  'automatizacion',
  'neumatica_hidraulica',
  'lubricacion',
  'general',
] as const;
/** El código de una fila de la tabla `especialidades`. */
export type Especialidad = string;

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
  'maestros.gestionar',
  'proveedores.ver',
  'almacen.ver',
  'almacen.consumir',
  'almacen.gestionar',
  'preventivo.medir',
  'costes.ver',
  'costes.gestionar',
  'produccion.registrar',
] as const;
export type Permiso = (typeof PERMISOS)[number];

/**
 * - Administrador: todo, y además gestiona personas, ajustes y las tablas maestras (ubicaciones, proveedores,
 *   almacenes, especialidades, familias de repuestos, magnitudes y codificación de averías).
 * - Responsable de mantenimiento: aprueba avisos, planifica y asigna órdenes, valida los cierres, gestiona activos,
 *   planes preventivos, puntos de medida y el almacén (repuestos, entradas, pedidos), y ve indicadores y proveedores.
 * - Técnico: ve todas las órdenes, ejecuta las que tiene asignadas y las cierra con la taxonomía; puede avisar, saca
 *   repuestos del almacén para sus órdenes y apunta las medidas del mantenimiento basado en la condición.
 * - Operador de máquina (por ejemplo, profesorado o alumnado del taller): avisa de averías y registra el uso.
 *   Solo ve sus propios avisos.
 * - Solo consulta (dirección, auditoría, tutoría): lo ve todo, no cambia nada.
 *
 * Quien gestiona el almacén también puede sacar repuestos; quien gestiona el preventivo también puede medir.
 * Los costes y el presupuesto los ve dirección (consulta) y los fija el responsable. La producción (piezas y paradas
 * de cada turno, para el OEE) la apunta quien trabaja en la máquina.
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
    'proveedores.ver',
    'almacen.ver',
    'almacen.consumir',
    'almacen.gestionar',
    'preventivo.medir',
    'costes.ver',
    'costes.gestionar',
    'produccion.registrar',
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
    'proveedores.ver',
    'almacen.ver',
    'almacen.consumir',
    'preventivo.medir',
  ],
  operador: ['activos.ver', 'uso.registrar', 'ordenes.avisar', 'taxonomia.ver', 'produccion.registrar'],
  consulta: [
    'activos.ver',
    'ordenes.ver_todas',
    'preventivo.ver',
    'taxonomia.ver',
    'indicadores.ver',
    'proveedores.ver',
    'almacen.ver',
    'costes.ver',
  ],
};

export const permisosDe = (rol: Rol): Permiso[] => [...MATRIZ[rol]];

export const puede = (rol: Rol, permiso: Permiso): boolean => MATRIZ[rol].includes(permiso);

export const esRol = (v: unknown): v is Rol => typeof v === 'string' && (ROLES as readonly string[]).includes(v);
