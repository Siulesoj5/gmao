import type { Permiso, Yo } from '../sesion/sesion.svelte.ts';
import type { NombreIcono } from './iconos.ts';

export type Modulo = Yo['modulos'][number];

export type Ruta =
  | '/'
  | '/panel'
  | '/ordenes'
  | '/plan'
  | '/paradas'
  | '/correctivo'
  | '/preventivo'
  | '/contratos'
  | '/preventivo/prevision'
  | '/averias'
  | '/rondas'
  | '/diagnosticos'
  | '/procedimientos'
  | '/documentos'
  | '/normas'
  | '/mejora'
  | '/instrumentos'
  | '/calidad'
  | '/amfe'
  | '/autoevaluacion'
  | '/sistema-calidad'
  | '/no-conformidades'
  | '/auditorias'
  | '/proyectos'
  | '/controles'
  | '/sugerencias'
  | '/activos'
  | '/modelos'
  | '/activos/puestos'
  | '/inventarios'
  | '/almacen'
  | '/almacen/solicitudes'
  | '/almacen/revisiones'
  | '/almacen/reparaciones'
  | '/almacen/recuentos'
  | '/almacen/cuentas'
  | '/almacen/analisis'
  | '/almacen/importancia'
  | '/almacen/ajeno'
  | '/almacen/protegido'
  | '/almacen/cuadro'
  | '/proveedores'
  | '/produccion'
  | '/indicadores'
  | '/costes'
  | '/costes/trabajos'
  | '/costes/unidades'
  | '/costes/paradas'
  | '/costes/maquinas'
  | '/costes/sale-mal'
  | '/costes/comunes'
  | '/costes/prevision'
  | '/informe'
  | '/taxonomia'
  | '/maestros'
  | '/administracion'
  | '/ausencias'
  | '/actividades'
  | '/turnos'
  | '/competencias'
  | '/entregas'
  | '/maletines'
  | '/usuarios'
  | '/importar'
  | '/configuracion'
  | '/restricciones'
  | '/masivas'
  | '/consola'
  | '/invitaciones'
  | '/roles'
  | '/cuentas-tecnicas'
  | '/integraciones';

/**
 * Una pantalla del programa, el permiso que hace falta para verla y el módulo al que pertenece. Quien no tiene el
 * permiso no la ve, y tampoco sale si el módulo está apagado en la organización en la que se trabaja.
 */
export interface Pagina {
  ruta: Ruta;
  nombre: string;
  permiso: Permiso | null;
  /** Otro permiso que también da acceso. */
  tambien?: Permiso | readonly Permiso[];
  /** El módulo que tiene que estar activado. */
  modulo?: Modulo;
}

/**
 * Una entrada del menú lateral. Agrupa varias pantallas, que salen como pestañas encima del contenido; la entrada lleva
 * a la primera que la persona puede ver, y no sale si no puede ver ninguna.
 */
export interface Seccion {
  nombre: string;
  icono: NombreIcono;
  paginas: readonly Pagina[];
  /** La sección pinta sus propias pestañas en la cabecera de cada página, así que el marco no pone las suyas. */
  pestanasPropias?: boolean;
}

/** Las quince secciones del menú, en bloques que se separan con una línea. */
export const BLOQUES: readonly (readonly Seccion[])[] = [
  [
    {
      nombre: 'Panel de control',
      icono: 'panel',
      pestanasPropias: true,
      paginas: [
        { ruta: '/', nombre: 'Mi resumen', permiso: null },
        { ruta: '/panel', nombre: 'Taller', permiso: 'panel.ver' },
      ],
    },
  ],
  [
    {
      nombre: 'Activos',
      icono: 'activos',
      paginas: [
        { ruta: '/activos', nombre: 'Máquinas', permiso: 'activos.ver' },
        { ruta: '/modelos', nombre: 'Modelos', permiso: 'activos.ver' },
        { ruta: '/activos/puestos', nombre: 'Puestos de máquina', permiso: 'activos.ver' },
        { ruta: '/inventarios', nombre: 'Inventarios', permiso: 'activos.ver' },
        {
          ruta: '/produccion',
          nombre: 'Producción y OEE',
          permiso: 'produccion.registrar',
          tambien: 'indicadores.ver',
          modulo: 'produccion',
        },
      ],
    },
    {
      nombre: 'Avisos de avería',
      icono: 'averias',
      paginas: [
        { ruta: '/correctivo', nombre: 'Avisos', permiso: 'ordenes.ver_todas', modulo: 'correctivo' },
        { ruta: '/averias', nombre: 'Historial de averías', permiso: 'ordenes.ver_todas', modulo: 'correctivo' },
      ],
    },
    {
      nombre: 'Órdenes de trabajo',
      icono: 'ordenes',
      paginas: [
        { ruta: '/ordenes', nombre: 'Órdenes de trabajo', permiso: 'ordenes.avisar', tambien: 'ordenes.ver_todas' },
      ],
    },
    {
      nombre: 'Planes de mantenimiento',
      icono: 'planes',
      paginas: [
        { ruta: '/preventivo', nombre: 'Planes', permiso: 'preventivo.ver', modulo: 'preventivo' },
        { ruta: '/preventivo/prevision', nombre: 'Previsión', permiso: 'preventivo.ver', modulo: 'preventivo' },
        { ruta: '/rondas', nombre: 'Rondas de medida', permiso: 'preventivo.medir', modulo: 'rondas' },
        { ruta: '/diagnosticos', nombre: 'Informes de especialistas', permiso: 'preventivo.ver', modulo: 'preventivo' },
      ],
    },
    {
      nombre: 'Planificación',
      icono: 'planificacion',
      paginas: [
        { ruta: '/plan', nombre: 'Plan semanal', permiso: 'ordenes.planificar', modulo: 'plan' },
        { ruta: '/paradas', nombre: 'Paradas programadas', permiso: 'ordenes.planificar', modulo: 'plan' },
      ],
    },
  ],
  [
    {
      nombre: 'Procedimientos y documentación',
      icono: 'procedimientos',
      paginas: [
        { ruta: '/documentos', nombre: 'Documentos', permiso: 'documentos.ver' },
        { ruta: '/normas', nombre: 'Leyes y normas', permiso: 'documentos.ver' },
        { ruta: '/procedimientos', nombre: 'Gamas de trabajo', permiso: 'preventivo.ver', modulo: 'preventivo' },
        { ruta: '/taxonomia', nombre: 'Codificación de averías', permiso: 'taxonomia.ver' },
      ],
    },
    {
      nombre: 'Personal y recursos',
      icono: 'personal',
      paginas: [
        { ruta: '/usuarios', nombre: 'Personas', permiso: 'usuarios.gestionar' },
        { ruta: '/ausencias', nombre: 'Ausencias', permiso: 'ordenes.planificar' },
        {
          ruta: '/actividades',
          nombre: 'Reuniones y otras tareas',
          permiso: 'ordenes.ejecutar',
          tambien: 'ordenes.planificar',
        },
        { ruta: '/turnos', nombre: 'Turnos y guardias', permiso: 'ordenes.planificar' },
        { ruta: '/competencias', nombre: 'Competencias y formación', permiso: 'ordenes.planificar' },
        { ruta: '/entregas', nombre: 'Herramientas y EPI', permiso: 'almacen.gestionar', modulo: 'almacen' },
        { ruta: '/maletines', nombre: 'Maletines', permiso: 'almacen.gestionar', modulo: 'almacen' },
        { ruta: '/invitaciones', nombre: 'Invitaciones', permiso: 'usuarios.gestionar' },
        { ruta: '/cuentas-tecnicas', nombre: 'Cuentas técnicas', permiso: 'usuarios.gestionar' },
        { ruta: '/integraciones', nombre: 'Integraciones', permiso: 'usuarios.gestionar' },
        { ruta: '/roles', nombre: 'Roles propios', permiso: 'usuarios.gestionar' },
      ],
    },
    {
      nombre: 'Repuestos',
      icono: 'repuestos',
      paginas: [
        { ruta: '/almacen', nombre: 'Almacén', permiso: 'almacen.ver', modulo: 'almacen' },
        { ruta: '/almacen/solicitudes', nombre: 'Solicitudes de compra', permiso: 'almacen.ver', modulo: 'almacen' },
        { ruta: '/almacen/revisiones', nombre: 'Material por revisar', permiso: 'almacen.ver', modulo: 'almacen' },
        { ruta: '/almacen/reparaciones', nombre: 'Piezas por arreglar', permiso: 'almacen.ver', modulo: 'almacen' },
        { ruta: '/almacen/recuentos', nombre: 'Recuentos', permiso: 'almacen.ver', modulo: 'almacen' },
        { ruta: '/almacen/cuentas', nombre: 'Cuentas del almacén', permiso: 'almacen.ver', modulo: 'almacen' },
        { ruta: '/almacen/cuadro', nombre: 'Cómo va el almacén', permiso: 'almacen.ver', modulo: 'almacen' },
        { ruta: '/almacen/analisis', nombre: 'Gasto y sobrantes', permiso: 'almacen.ver', modulo: 'almacen' },
        { ruta: '/almacen/importancia', nombre: 'Los más importantes', permiso: 'almacen.ver', modulo: 'almacen' },
        { ruta: '/almacen/ajeno', nombre: 'Material de otros', permiso: 'almacen.ver', modulo: 'almacen' },
        { ruta: '/almacen/protegido', nombre: 'Material protegido', permiso: 'almacen.ver', modulo: 'almacen' },
      ],
    },
    {
      nombre: 'Servicios externos',
      icono: 'externos',
      paginas: [
        { ruta: '/proveedores', nombre: 'Proveedores', permiso: 'proveedores.ver', modulo: 'proveedores' },
        { ruta: '/contratos', nombre: 'Contratos y garantías', permiso: 'proveedores.ver', modulo: 'externos' },
      ],
    },
  ],
  [
    {
      nombre: 'Costes y presupuestos',
      icono: 'costes',
      paginas: [
        { ruta: '/costes', nombre: 'Costes y presupuesto', permiso: 'costes.ver', modulo: 'costes' },
        { ruta: '/costes/trabajos', nombre: 'Presupuestos de trabajos', permiso: 'costes.ver', modulo: 'costes' },
        { ruta: '/costes/maquinas', nombre: 'Lo que cuesta cada máquina', permiso: 'costes.ver', modulo: 'costes' },
        { ruta: '/costes/comunes', nombre: 'Repartir los gastos de todas', permiso: 'costes.ver', modulo: 'costes' },
        { ruta: '/costes/prevision', nombre: 'Lo que costará', permiso: 'costes.ver', modulo: 'costes' },
        { ruta: '/costes/sale-mal', nombre: 'Lo que cuesta lo que sale mal', permiso: 'costes.ver', modulo: 'costes' },
        { ruta: '/costes/paradas', nombre: 'Coste de las paradas', permiso: 'costes.ver', modulo: 'costes' },
        { ruta: '/costes/unidades', nombre: 'Unidades de obra', permiso: 'costes.ver', modulo: 'costes' },
      ],
    },
    {
      nombre: 'Gestión de calidad',
      icono: 'calidad',
      pestanasPropias: true,
      paginas: [
        { ruta: '/calidad', nombre: 'Pendiente de calidad', permiso: 'ordenes.ver_todas', modulo: 'mejora' },
        { ruta: '/no-conformidades', nombre: 'No conformidades', permiso: 'ordenes.ver_todas', modulo: 'mejora' },
        { ruta: '/controles', nombre: 'Controles', permiso: 'ordenes.ver_todas', modulo: 'mejora' },
        { ruta: '/auditorias', nombre: 'Auditorías', permiso: 'ordenes.ver_todas', modulo: 'mejora' },
        { ruta: '/instrumentos', nombre: 'Aparatos de medida', permiso: 'preventivo.ver', modulo: 'mejora' },
        { ruta: '/amfe', nombre: 'Qué puede fallar', permiso: 'ordenes.ver_todas', modulo: 'mejora' },
        { ruta: '/mejora', nombre: 'Causa raíz y mejora', permiso: 'ordenes.ver_todas', modulo: 'mejora' },
        { ruta: '/proyectos', nombre: 'Proyectos de mejora', permiso: 'ordenes.ver_todas', modulo: 'mejora' },
        { ruta: '/sistema-calidad', nombre: 'Procesos y riesgos', permiso: 'ordenes.ver_todas', modulo: 'mejora' },
        { ruta: '/autoevaluacion', nombre: 'Autoevaluación', permiso: 'ordenes.ver_todas', modulo: 'mejora' },
        {
          ruta: '/sugerencias',
          nombre: 'Buzón de sugerencias',
          permiso: 'sugerencias.enviar',
          tambien: 'sugerencias.gestionar',
          modulo: 'sugerencias',
        },
      ],
    },
    {
      nombre: 'Indicadores e informes',
      icono: 'indicadores',
      pestanasPropias: true,
      paginas: [
        { ruta: '/indicadores', nombre: 'Indicadores', permiso: 'indicadores.ver', modulo: 'indicadores' },
        { ruta: '/informe', nombre: 'Informe mensual', permiso: 'indicadores.ver', modulo: 'indicadores' },
      ],
    },
  ],
  [
    {
      nombre: 'Maestros',
      icono: 'maestros',
      pestanasPropias: true,
      paginas: [
        { ruta: '/maestros', nombre: 'Tablas maestras', permiso: 'maestros.gestionar', tambien: 'catalogos.gestionar' },
        {
          ruta: '/importar',
          nombre: 'Cargar desde Excel',
          permiso: 'activos.editar',
          tambien: ['almacen.gestionar', 'preventivo.gestionar', 'usuarios.gestionar'],
        },
      ],
    },
    {
      nombre: 'Administración',
      icono: 'administracion',
      pestanasPropias: true,
      paginas: [
        { ruta: '/consola', nombre: 'Consola', permiso: 'organizaciones.gestionar', tambien: 'usuarios.gestionar' },
        { ruta: '/administracion', nombre: 'Organizaciones', permiso: 'organizaciones.gestionar' },
        { ruta: '/restricciones', nombre: 'Restricciones por campo', permiso: 'organizaciones.gestionar' },
        {
          ...{ ruta: '/masivas', nombre: 'Cambios en bloque', permiso: 'usuarios.gestionar' },
          tambien: ['activos.editar', 'ordenes.planificar'],
        },
        { ruta: '/configuracion', nombre: 'Configuración', permiso: 'ajustes.gestionar' },
      ],
    },
  ],
];

const puedeVer = (p: Pagina, permisos: readonly string[], modulos?: readonly string[]) =>
  (p.permiso === null || [p.permiso, p.tambien ?? []].flat().some((x) => permisos.includes(x))) &&
  (p.modulo === undefined || modulos === undefined || modulos.includes(p.modulo));

/**
 * Los bloques del menú que ve alguien con estos permisos y estos módulos activados (sin `modulos`, todos): en cada
 * sección solo las pantallas que puede ver, sin secciones vacías ni bloques vacíos. `ocultas` son las que su
 * organización ha quitado del menú (ADR 0202): solo dejan de salir, el servidor sigue decidiendo lo que se puede hacer.
 */
export function menuPara(
  permisos: readonly string[],
  modulos?: readonly string[],
  ocultas: readonly string[] = [],
): Seccion[][] {
  return BLOQUES.map((bloque) =>
    bloque
      .map((s) => ({
        ...s,
        paginas: s.paginas.filter((p) => puedeVer(p, permisos, modulos) && !ocultas.includes(p.ruta)),
      }))
      .filter((s) => s.paginas.length > 0),
  ).filter((b) => b.length > 0);
}

/** Las pantallas que ve alguien, en el orden del menú. */
export function paginasPara(permisos: readonly string[], modulos?: readonly string[]): Pagina[] {
  return menuPara(permisos, modulos).flatMap((b) => b.flatMap((s) => s.paginas));
}

/**
 * La sección a la que pertenece una dirección (sin la base de la aplicación): la de la pantalla cuya ruta es el
 * comienzo más largo de la dirección, para que la ficha de una máquina (`/activos/12`) caiga en Activos. El inicio
 * solo cuenta si la dirección es exactamente `/`.
 */
export function seccionDe(secciones: readonly Seccion[], ruta: string): { seccion: Seccion; pagina: Pagina } | null {
  let mejor: { seccion: Seccion; pagina: Pagina } | null = null;
  for (const seccion of secciones)
    for (const pagina of seccion.paginas) {
      const coincide = pagina.ruta === '/' ? ruta === '/' : ruta === pagina.ruta || ruta.startsWith(`${pagina.ruta}/`);
      if (coincide && (!mejor || pagina.ruta.length > mejor.pagina.ruta.length)) mejor = { seccion, pagina };
    }
  return mejor;
}
