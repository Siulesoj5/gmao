/**
 * Roles, especialidades y permisos. Es la única fuente de verdad de quién puede qué: el servidor lo comprueba en cada
 * ruta y la pantalla recibe la lista de permisos de la persona en `/api/yo` para enseñar o no cada cosa.
 *
 * Cada persona tiene un rol (lo que puede hacer) y, si es técnico u operador, una especialidad (de qué trabajos se
 * encarga), que sirve para repartir las órdenes de trabajo.
 */

export const ROLES = ['administrador', 'responsable', 'tecnico', 'operador', 'consulta', 'soporte'] as const;
export type Rol = (typeof ROLES)[number];

export const ROL_NOMBRES: Record<Rol, string> = {
  administrador: 'Administrador',
  responsable: 'Responsable de mantenimiento',
  tecnico: 'Técnico de mantenimiento',
  operador: 'Operador de máquina',
  consulta: 'Solo consulta',
  soporte: 'Soporte',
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
  'sugerencias.enviar',
  'sugerencias.gestionar',
  'compras.aprobar',
  'organizaciones.gestionar',
  'auditoria.ver',
  'panel.ver',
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
 * - Solo consulta (dirección, auditoría): lo ve todo, no cambia nada.
 * - Soporte: quien da soporte técnico del programa. No ve nada de ninguna organización hasta que un administrador de
 *   ella le autoriza, por un tiempo; entonces solo mira, y queda todo en la auditoría.
 *
 * Los permisos económicos (ver costes, fijar el presupuesto, aprobar el gasto de un trabajo externo) van aparte de los
 * técnicos: aprobar gastos (`compras.aprobar`) solo lo tiene el administrador, y se puede conceder a otra persona
 * sin darle más permisos técnicos (permisos propios de cada persona, en `usuario_permisos`).
 * Todos, salvo la consulta y el soporte, pueden enviar sugerencias; las gestiona el responsable.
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
    'sugerencias.enviar',
    'sugerencias.gestionar',
    'panel.ver',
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
    'sugerencias.enviar',
  ],
  operador: [
    'activos.ver',
    'uso.registrar',
    'ordenes.avisar',
    'taxonomia.ver',
    'produccion.registrar',
    'sugerencias.enviar',
  ],
  consulta: [
    'activos.ver',
    'ordenes.ver_todas',
    'preventivo.ver',
    'taxonomia.ver',
    'indicadores.ver',
    'proveedores.ver',
    'almacen.ver',
    'costes.ver',
    'panel.ver',
  ],
  soporte: [],
};

export const permisosDe = (rol: Rol): Permiso[] => [...MATRIZ[rol]];

export const puede = (rol: Rol, permiso: Permiso): boolean => MATRIZ[rol].includes(permiso);

/** Lo que puede hacer el soporte en una organización mientras tiene el acceso autorizado: solo mirar. */
export const PERMISOS_SOPORTE: readonly Permiso[] = MATRIZ.consulta;

/** Permisos propios de una persona: además de los de su rol (concedido) o quitados de su rol. */
export interface PermisoPropio {
  permiso: Permiso;
  concedido: boolean;
}

/**
 * Los permisos de una persona en la organización en la que está trabajando (permisos por ámbito):
 * - los de su rol, si la organización es la suya o cuelga de ella (`enSuRama`), con sus permisos propios encima;
 * - los de cada alcance de administración que cubra esa organización;
 * - los de consulta, si tiene un acceso de soporte autorizado para ella.
 */
export function permisosEfectivos(x: {
  rol: Rol;
  enSuRama: boolean;
  alcances: readonly (readonly Permiso[])[];
  soporte: boolean;
  propios: readonly PermisoPropio[];
}): Permiso[] {
  const out = new Set<Permiso>(x.enSuRama ? MATRIZ[x.rol] : []);
  if (x.enSuRama) {
    for (const p of x.propios) {
      if (p.concedido) out.add(p.permiso);
      else out.delete(p.permiso);
    }
  }
  for (const a of x.alcances) for (const p of a) out.add(p);
  if (x.soporte) for (const p of PERMISOS_SOPORTE) out.add(p);
  return PERMISOS.filter((p) => out.has(p));
}

export const esPermiso = (v: unknown): v is Permiso =>
  typeof v === 'string' && (PERMISOS as readonly string[]).includes(v);

export const esRol = (v: unknown): v is Rol => typeof v === 'string' && (ROLES as readonly string[]).includes(v);
