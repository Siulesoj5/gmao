/**
 * Roles, especialidades y permisos. Es la única fuente de verdad de quién puede qué: el servidor lo comprueba en cada
 * ruta y la pantalla recibe la lista de permisos de la persona en `/api/yo` para enseñar o no cada cosa.
 *
 * Cada persona tiene un rol (lo que puede hacer) y, si es técnico u operador, una especialidad (de qué trabajos se
 * encarga), que sirve para repartir las órdenes de trabajo.
 */
import { fail } from '../../../shared/errors.ts';

export const ROLES = [
  'administrador',
  'responsable',
  'tecnico',
  'operador',
  'consulta',
  'soporte',
  'plataforma',
] as const;
export type Rol = (typeof ROLES)[number];

export const ROL_NOMBRES: Record<Rol, string> = {
  administrador: 'Administrador',
  responsable: 'Responsable de mantenimiento',
  tecnico: 'Técnico de mantenimiento',
  operador: 'Operador de máquina',
  consulta: 'Solo consulta',
  soporte: 'Soporte',
  plataforma: 'Administración de la plataforma',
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
  'ordenes.quitar_peligro',
  'ordenes.ejecutar',
  'preventivo.ver',
  'preventivo.gestionar',
  'documentos.ver',
  'documentos.editar',
  'documentos.aprobar',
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
  'catalogos.gestionar',
  'derechos.gestionar',
] as const;
export type Permiso = (typeof PERMISOS)[number];

/**
 * Permisos de ámbito central: cambian lo que es común a toda la instalación (catálogos compartidos, codificación de
 * averías, proveedores, ajustes generales, derechos de uso de cada organización). Solo valen si vienen de la organización central (la persona es de ella o
 * tiene un alcance de administración puesto en ella) y nunca dentro de un entorno de prueba: así el administrador de
 * una organización no cambia lo de las demás, y lo que se ensaya en una copia no llega a los datos reales.
 */
export const PERMISOS_CENTRALES: readonly Permiso[] = [
  'catalogos.gestionar',
  'ajustes.gestionar',
  'derechos.gestionar',
];

/**
 * La organización central: la que crea la primera migración (la 1). De ella cuelga todo lo demás y en ella está la
 * administración de la instalación.
 */
export const ORGANIZACION_CENTRAL = 1;

/**
 * - Administrador: todo, y además gestiona personas, ajustes y las tablas maestras (ubicaciones, proveedores,
 *   almacenes, especialidades, familias de repuestos, magnitudes y codificación de averías).
 * - Responsable de mantenimiento: aprueba avisos y documentos, planifica y asigna órdenes, valida los cierres, gestiona activos,
 *   planes preventivos, puntos de medida y el almacén (repuestos, entradas, pedidos), y ve indicadores y proveedores.
 * - Técnico: ve todas las órdenes, ejecuta las que tiene asignadas y las cierra con la taxonomía; puede avisar, saca
 *   repuestos del almacén para sus órdenes y apunta las medidas del mantenimiento basado en la condición.
 * - Operador de máquina (por ejemplo, profesorado o alumnado del taller): avisa de averías y registra el uso.
 *   Solo ve sus propios avisos.
 * - Solo consulta (dirección, auditoría): lo ve todo, no cambia nada.
 * - Soporte: quien da soporte técnico del programa. No ve nada de ninguna organización hasta que un administrador de
 *   ella le autoriza, por un tiempo; entonces solo mira, y queda todo en la auditoría.
 * - Administración de la plataforma: quien administra la instalación (organizaciones, sus estados y módulos,
 *   catálogos comunes, ajustes generales y auditoría) sin ver los datos de mantenimiento de ninguna organización.
 *   Para mirarlos necesita, como el soporte, un acceso autorizado por la propia organización.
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
    'ordenes.quitar_peligro',
    'ordenes.ejecutar',
    'preventivo.ver',
    'preventivo.gestionar',
    'documentos.ver',
    'documentos.editar',
    'documentos.aprobar',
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
    'documentos.ver',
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
    'documentos.ver',
    'taxonomia.ver',
    'produccion.registrar',
    'sugerencias.enviar',
  ],
  consulta: [
    'activos.ver',
    'ordenes.ver_todas',
    'preventivo.ver',
    'documentos.ver',
    'taxonomia.ver',
    'indicadores.ver',
    'proveedores.ver',
    'almacen.ver',
    'costes.ver',
    'panel.ver',
  ],
  soporte: [],
  plataforma: [
    'organizaciones.gestionar',
    'auditoria.ver',
    'catalogos.gestionar',
    'ajustes.gestionar',
    'derechos.gestionar',
  ],
};

export const permisosDe = (rol: Rol): Permiso[] => [...MATRIZ[rol]];

export const puede = (rol: Rol, permiso: Permiso): boolean => MATRIZ[rol].includes(permiso);

/** Lo que puede hacer el soporte en una organización mientras tiene el acceso autorizado: solo mirar. */
export const PERMISOS_SOPORTE: readonly Permiso[] = MATRIZ.consulta;

/**
 * Lo que da un acceso de emergencia: el trabajo de la organización entero, pero nada que dé acceso a otros, cambie la
 * organización, toque lo que es común a todas o enseñe la auditoría (ver features/emergencia).
 */
export const PERMISOS_EMERGENCIA: readonly Permiso[] = PERMISOS.filter(
  (p) =>
    !PERMISOS_CENTRALES.includes(p) && !['usuarios.gestionar', 'organizaciones.gestionar', 'auditoria.ver'].includes(p),
);

/**
 * Lo más que puede llegar a cambiar el soporte, y solo lo que la organización le autorice de forma expresa en cada
 * acceso: lo mismo que una emergencia, sin dar acceso a otros, cambiar la organización, tocar lo común ni ver la
 * auditoría (ADR 0201).
 */
export const PERMISOS_SOPORTE_ESCRITURA: readonly Permiso[] = PERMISOS_EMERGENCIA;

/**
 * Permisos propios de una persona: además de los de su rol (concedido) o prohibidos (no concedido). Una concesión
 * puede caducar (`hasta`, en UTC con el formato de SQLite): a partir de ese momento deja de valer sin tocar el rol.
 */
export interface PermisoPropio {
  permiso: Permiso;
  concedido: boolean;
  hasta?: string | null;
}

/** De dónde sale un permiso, para explicarlo en la simulación. */
export type OrigenPermiso =
  | { tipo: 'rol'; rol: Rol }
  | { tipo: 'rol_propio'; rol_id: number; nombre: string }
  | { tipo: 'propio'; hasta: string | null }
  | { tipo: 'alcance'; organizacion_id: number }
  | { tipo: 'delegacion'; otorgante_id: number; hasta: string }
  | { tipo: 'emergencia'; hasta: string }
  | { tipo: 'soporte' };

/** Un permiso que otra persona ha delegado en esta, ya comprobado (vigente y el otorgante aún lo tiene). */
export interface PermisoDelegado {
  permiso: Permiso;
  otorgante_id: number;
  hasta: string;
}

/** Un permiso que la persona tendría por alguna vía pero que no vale aquí, y por qué. */
export interface PermisoDescartado {
  permiso: Permiso;
  motivo: 'prohibido' | 'solo_central' | 'entorno_prueba';
}

export interface EvaluacionPermisos {
  permisos: Permiso[];
  origenes: Partial<Record<Permiso, OrigenPermiso[]>>;
  descartados: PermisoDescartado[];
}

/**
 * Un rol propio de una organización (ADR 0030): parte de una plantilla (el rol de la relación) y le añade o le quita
 * permisos. Solo cuenta si está activo; si no, vale la plantilla tal cual.
 */
export interface RolPropioAplicable {
  id: number;
  nombre: string;
  anadidos: readonly Permiso[];
  quitados: readonly Permiso[];
}

/** Los roles del programa que sirven de plantilla para un rol propio (el soporte y la plataforma no). */
export const PLANTILLAS: readonly Rol[] = ['administrador', 'responsable', 'tecnico', 'operador', 'consulta'];

/** Los permisos que da un rol propio: los de su plantilla, sin los quitados y con los añadidos. */
export const permisosDeRolPropio = (plantilla: Rol, r: Pick<RolPropioAplicable, 'anadidos' | 'quitados'>): Permiso[] =>
  PERMISOS.filter((p) => (MATRIZ[plantilla].includes(p) && !r.quitados.includes(p)) || r.anadidos.includes(p));

/**
 * Comprueba lo que un rol propio cambia de su plantilla. Añadir lo que la plantilla ya da, o quitar lo que no da, no
 * cambia nada y se rechaza para que se vea; los permisos centrales no se añaden (solo valen desde la central y se dan
 * con un alcance de administración). Devuelve los cambios ordenados.
 */
export function comprobarAjustesRol(
  plantilla: Rol,
  cambios: readonly { permiso: unknown; concedido: unknown }[],
): { anadidos: Permiso[]; quitados: Permiso[] } {
  const anadidos = new Set<Permiso>();
  const quitados = new Set<Permiso>();
  for (const c of cambios) {
    if (!esPermiso(c.permiso)) fail(400, `Permiso no válido: ${String(c.permiso)}`);
    const tieneYa = MATRIZ[plantilla].includes(c.permiso);
    if (c.concedido === true) {
      if (tieneYa) fail(400, `«${c.permiso}» ya lo da la plantilla`);
      if (PERMISOS_CENTRALES.includes(c.permiso))
        fail(409, `«${c.permiso}» solo vale desde la organización central: se da con un alcance`);
      anadidos.add(c.permiso);
    } else {
      if (!tieneYa) fail(400, `«${c.permiso}» no lo da la plantilla: no hay nada que quitar`);
      quitados.add(c.permiso);
    }
  }
  return { anadidos: PERMISOS.filter((p) => anadidos.has(p)), quitados: PERMISOS.filter((p) => quitados.has(p)) };
}

/** Un alcance de administración que cubre la organización: dónde está puesto y qué permisos da. */
export interface AlcanceAplicable {
  organizacion_id: number;
  permisos: readonly Permiso[];
}

/**
 * Los permisos de una persona en la organización en la que está trabajando, con su origen. Reglas sin base de datos:
 * 1. Los de su rol (o los de su rol propio, si tiene uno), si la organización es la suya o cuelga de ella
 *    (`enSuRama`), y sus permisos propios concedidos y vigentes.
 * 2. Los de cada alcance de administración que cubra esa organización.
 * 3. Los de consulta, si tiene un acceso de soporte autorizado y vigente para ella, y los que ese acceso le autorice
 *    a cambiar de forma expresa.
 * 4. Los que otra persona le ha delegado allí, si sigue teniendo relación con la organización (`enSuRama`).
 * 5. Los de un acceso de emergencia en curso, si sigue teniendo relación con la organización.
 * 6. Una prohibición (permiso propio no concedido) prevalece sobre todo lo anterior, venga de donde venga.
 * 7. Los permisos de ámbito central solo valen si la fuente está en la organización central, y nunca dentro de un
 *    entorno de prueba.
 * Ante la duda, no se concede: lo que no sale de ninguna fuente no se tiene.
 */
export function evaluarPermisos(x: {
  rol: Rol;
  /** El rol propio de su relación, si tiene uno activo: cambia lo que da el rol. */
  rolPropio?: RolPropioAplicable | null;
  enSuRama: boolean;
  /** ¿Es la persona de la organización central? (para los permisos centrales de su rol y propios) */
  rolCentral?: boolean;
  alcances: readonly AlcanceAplicable[];
  soporte: boolean;
  /** Lo que la organización le ha autorizado a cambiar con ese acceso de soporte (por defecto, nada). */
  soporteEscritura?: readonly Permiso[];
  /** Hasta cuándo tiene un acceso de emergencia en esta organización (ya comprobado). */
  emergencia?: string | null;
  propios: readonly PermisoPropio[];
  /** Permisos delegados por otras personas en esta organización (ya comprobados). */
  delegados?: readonly PermisoDelegado[];
  /** ¿Es la organización en la que trabaja un entorno de prueba? */
  entornoPrueba?: boolean;
  /** Para saber si un permiso propio ha caducado (formato de SQLite, UTC). Sin él, no caduca ninguno. */
  ahora?: string;
}): EvaluacionPermisos {
  const origenes = new Map<Permiso, OrigenPermiso[]>();
  const descartados: PermisoDescartado[] = [];
  const rolCentral = x.rolCentral ?? true;
  const anadir = (p: Permiso, o: OrigenPermiso, central: boolean) => {
    if (PERMISOS_CENTRALES.includes(p) && !central) {
      if (!descartados.some((d) => d.permiso === p)) descartados.push({ permiso: p, motivo: 'solo_central' });
      return;
    }
    origenes.set(p, [...(origenes.get(p) ?? []), o]);
  };
  const vigente = (p: PermisoPropio) => !p.hasta || !x.ahora || p.hasta > x.ahora;
  if (x.enSuRama) {
    const r = x.rolPropio;
    if (r)
      for (const p of permisosDeRolPropio(x.rol, r))
        anadir(p, { tipo: 'rol_propio', rol_id: r.id, nombre: r.nombre }, rolCentral);
    else for (const p of MATRIZ[x.rol]) anadir(p, { tipo: 'rol', rol: x.rol }, rolCentral);
    for (const p of x.propios)
      if (p.concedido && vigente(p)) anadir(p.permiso, { tipo: 'propio', hasta: p.hasta ?? null }, rolCentral);
  }
  for (const a of x.alcances)
    for (const p of a.permisos)
      anadir(p, { tipo: 'alcance', organizacion_id: a.organizacion_id }, a.organizacion_id === ORGANIZACION_CENTRAL);
  if (x.enSuRama)
    for (const d of x.delegados ?? [])
      if (!x.ahora || d.hasta > x.ahora)
        anadir(d.permiso, { tipo: 'delegacion', otorgante_id: d.otorgante_id, hasta: d.hasta }, false);
  if (x.enSuRama && x.emergencia)
    for (const p of PERMISOS_EMERGENCIA) anadir(p, { tipo: 'emergencia', hasta: x.emergencia }, false);
  if (x.soporte) {
    for (const p of PERMISOS_SOPORTE) anadir(p, { tipo: 'soporte' }, true);
    // La escritura autorizada nunca da permisos centrales ni de administración, aunque se hubieran guardado.
    for (const p of x.soporteEscritura ?? [])
      if (PERMISOS_SOPORTE_ESCRITURA.includes(p)) anadir(p, { tipo: 'soporte' }, false);
  }
  // Las prohibiciones valen también fuera de su rama (son de la persona en esa organización, no del rol).
  for (const p of x.propios) {
    if (p.concedido || !vigente(p)) continue;
    origenes.delete(p.permiso);
    if (!descartados.some((d) => d.permiso === p.permiso && d.motivo === 'prohibido'))
      descartados.push({ permiso: p.permiso, motivo: 'prohibido' });
  }
  if (x.entornoPrueba) {
    for (const p of PERMISOS_CENTRALES)
      if (origenes.delete(p)) descartados.push({ permiso: p, motivo: 'entorno_prueba' });
  }
  const permisos = PERMISOS.filter((p) => origenes.has(p));
  return {
    permisos,
    origenes: Object.fromEntries(permisos.map((p) => [p, origenes.get(p)!])) as EvaluacionPermisos['origenes'],
    descartados: descartados.filter((d) => !origenes.has(d.permiso)),
  };
}

/**
 * Atajo con la forma de antes: los alcances como listas de permisos (puestos en la organización central) y sin
 * caducidades. Lo usan las pruebas de las reglas.
 */
export const permisosEfectivos = (x: {
  rol: Rol;
  enSuRama: boolean;
  alcances: readonly (readonly Permiso[])[];
  soporte: boolean;
  propios: readonly PermisoPropio[];
}): Permiso[] =>
  evaluarPermisos({
    ...x,
    alcances: x.alcances.map((permisos) => ({ organizacion_id: ORGANIZACION_CENTRAL, permisos })),
  }).permisos;

export const esPermiso = (v: unknown): v is Permiso =>
  typeof v === 'string' && (PERMISOS as readonly string[]).includes(v);

export const esRol = (v: unknown): v is Rol => typeof v === 'string' && (ROLES as readonly string[]).includes(v);
