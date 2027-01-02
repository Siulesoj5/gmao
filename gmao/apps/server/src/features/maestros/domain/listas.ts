/**
 * Las tablas maestras sencillas (código, nombre y, en algunas, un dato más), editables por el administrador desde
 * Tablas maestras. Cada una dice dónde se usan sus códigos: un código en uso no se borra, se da de baja.
 *
 * Las de modos, mecanismos, causas y métodos de detección son la parte de listas del maestro de codificación de
 * averías: siguen la estructura del anexo B de la ISO 14224:2016 y cada taller puede añadir las suyas.
 */
export interface Lista {
  tabla: string;
  nombre: string;
  /** El dato de más que lleva cada fila (columna y cómo se llama en pantalla), o null. */
  detalle: { columna: string; nombre: string; opcional?: boolean } | null;
  /** Un número más, opcional, que solo llevan algunas (cada cuántos meses toca una inspección). */
  numero?: { columna: string; nombre: string; min: number; max: number };
  /** Códigos que el programa necesita: se les cambia el nombre, pero no se dan de baja ni se borran. */
  fijos?: readonly string[];
  /** Consultas que cuentan cuántas veces se usa un código (con un único `?`). */
  usos: readonly string[];
}

export const LISTAS = {
  especialidades: {
    tabla: 'especialidades',
    nombre: 'Especialidades',
    detalle: null,
    usos: [
      'SELECT COUNT(*) FROM usuarios WHERE especialidad = ?',
      'SELECT COUNT(*) FROM ordenes WHERE especialidad = ?',
      'SELECT COUNT(*) FROM planes WHERE especialidad = ?',
      'SELECT COUNT(*) FROM puntos_medida WHERE especialidad = ?',
      'SELECT COUNT(*) FROM gamas WHERE especialidad = ?',
      'SELECT COUNT(*) FROM modelo_planes WHERE especialidad = ?',
      'SELECT COUNT(*) FROM politica_plazos WHERE especialidad = ?',
    ],
  },
  familias: {
    tabla: 'familias_repuesto',
    nombre: 'Familias de repuestos',
    detalle: null,
    usos: [
      'SELECT COUNT(*) FROM repuestos WHERE familia = ?',
      'SELECT COUNT(*) FROM familia_caracteristicas WHERE familia = ?',
    ],
  },
  magnitudes: {
    tabla: 'magnitudes',
    nombre: 'Magnitudes de medida',
    detalle: { columna: 'unidad', nombre: 'Unidad' },
    usos: ['SELECT COUNT(*) FROM puntos_medida WHERE magnitud = ?'],
  },
  sintomas: {
    tabla: 'sintomas',
    nombre: 'Lo que se nota',
    detalle: { columna: 'grupo', nombre: 'Grupo' },
    usos: ['SELECT COUNT(*) FROM orden_sintomas WHERE sintoma = ?'],
  },
  modos: {
    tabla: 'tax_modos',
    nombre: 'Modos de fallo',
    detalle: null,
    usos: ['SELECT COUNT(*) FROM ordenes WHERE modo = ?'],
  },
  mecanismos: {
    tabla: 'tax_mecanismos',
    nombre: 'Mecanismos de fallo',
    detalle: { columna: 'grupo', nombre: 'Grupo' },
    usos: [
      'SELECT COUNT(*) FROM ordenes WHERE mecanismo = ?',
      'SELECT COUNT(*) FROM tax_elementos WHERE mecanismo_esperado = ?',
    ],
  },
  causas: {
    tabla: 'tax_causas',
    nombre: 'Causas de fallo',
    detalle: { columna: 'grupo', nombre: 'Grupo' },
    usos: ['SELECT COUNT(*) FROM ordenes WHERE causa = ?'],
  },
  deteccion: {
    tabla: 'tax_deteccion',
    nombre: 'Métodos de detección',
    detalle: null,
    usos: ['SELECT COUNT(*) FROM ordenes WHERE deteccion = ?'],
  },
  reparaciones: {
    tabla: 'tipos_reparacion',
    nombre: 'Tipos de reparación',
    detalle: null,
    fijos: ['SUS'],
    usos: ['SELECT COUNT(*) FROM ordenes WHERE tipo_reparacion = ?'],
  },
  riesgos: {
    tabla: 'riesgos',
    nombre: 'Riesgos de las máquinas',
    detalle: null,
    usos: ['SELECT COUNT(*) FROM activo_riesgos WHERE riesgo = ?'],
  },
  epis: {
    tabla: 'epis',
    nombre: 'Equipos de protección (EPI)',
    detalle: { columna: 'normativa', nombre: 'Norma', opcional: true },
    // La máquina guarda los nombres separados por comas.
    usos: [
      `SELECT COUNT(*) FROM activos
       WHERE instr(', ' || epis || ',', ', ' || (SELECT e.nombre FROM epis e WHERE e.codigo = ?) || ',') > 0`,
      'SELECT COUNT(*) FROM repuestos WHERE epi = ?',
      'SELECT COUNT(*) FROM dotacion_lineas WHERE epi = ?',
    ],
  },
  unidades: {
    tabla: 'unidades',
    nombre: 'Unidades',
    detalle: { columna: 'simbolo', nombre: 'Símbolo' },
    // Se guarda el símbolo, no el código.
    usos: [
      'SELECT COUNT(*) FROM repuestos WHERE unidad = (SELECT n.simbolo FROM unidades n WHERE n.codigo = ?)',
      'SELECT COUNT(*) FROM gama_tareas WHERE unidad = (SELECT n.simbolo FROM unidades n WHERE n.codigo = ?)',
      `SELECT COUNT(DISTINCT g.id) FROM gama_tareas g INDEXED BY gama_tareas_tabla, json_each(g.tabla, '$.columnas') k
       WHERE g.tabla > '' AND json_extract(k.value, '$.unidad') = (SELECT n.simbolo FROM unidades n WHERE n.codigo = ?)`,
      'SELECT COUNT(*) FROM unidades_obra WHERE unidad = (SELECT n.simbolo FROM unidades n WHERE n.codigo = ?)',
      'SELECT COUNT(*) FROM unidad_obra_recursos WHERE unidad = (SELECT n.simbolo FROM unidades n WHERE n.codigo = ?)',
    ],
  },
  inspecciones: {
    tabla: 'tipos_inspeccion',
    nombre: 'Inspecciones obligatorias',
    detalle: { columna: 'normativa', nombre: 'Norma' },
    numero: { columna: 'meses', nombre: 'Cada (meses)', min: 1, max: 240 },
    usos: [
      'SELECT COUNT(*) FROM planes WHERE tipo_inspeccion = ?',
      'SELECT COUNT(*) FROM norma_alcances WHERE inspeccion = ?',
    ],
  },
  monedas: {
    tabla: 'monedas',
    nombre: 'Monedas (ISO 4217)',
    detalle: { columna: 'simbolo', nombre: 'Símbolo' },
    usos: ["SELECT COUNT(*) FROM organizacion_ajustes WHERE clave = 'moneda' AND valor = ?"],
  },
  modalidades_uso: {
    tabla: 'modalidades_uso',
    nombre: 'Modalidades del derecho de uso',
    detalle: null,
    // 1: de formación o demostración; no cuenta en el consumo ni cambia los catálogos comunes.
    numero: { columna: 'ficticia', nombre: 'Ficticia (1 sí, 0 no)', min: 0, max: 1 },
    fijos: ['comercial', 'educativa', 'demostracion', 'evaluacion', 'interna'],
    usos: ['SELECT COUNT(*) FROM derechos_uso WHERE modalidad = ?'],
  },
  centros_coste: {
    tabla: 'centros_coste',
    nombre: 'Centros de coste',
    detalle: null,
    usos: ['SELECT COUNT(*) FROM activos WHERE centro_coste = ?'],
  },
  motivos_externalizacion: {
    tabla: 'motivos_externalizacion',
    nombre: 'Motivos para encargar fuera',
    detalle: null,
    usos: ['SELECT COUNT(*) FROM ordenes WHERE motivo_externalizacion = ?'],
  },
  motivos_fecha: {
    tabla: 'motivos_fecha',
    nombre: 'Motivos para cambiar una fecha',
    detalle: null,
    // El que se pone al llevar los días de una parada a sus órdenes.
    fijos: ['PAR'],
    usos: ['SELECT COUNT(*) FROM orden_fechas WHERE motivo = ?'],
  },
  motivos_planificar: {
    tabla: 'motivos_planificar',
    nombre: 'Motivos para adelantar o retrasar',
    detalle: null,
    usos: ['SELECT COUNT(*) FROM orden_turnos WHERE motivo = ?'],
  },
  tipos_actividad: {
    tabla: 'tipos_actividad',
    nombre: 'Tipos de tarea sin orden',
    detalle: null,
    usos: ['SELECT COUNT(*) FROM actividades WHERE tipo = ?'],
  },
  etiquetas: {
    tabla: 'etiquetas_orden',
    nombre: 'Etiquetas de las órdenes',
    detalle: null,
    usos: ['SELECT COUNT(*) FROM orden_etiquetas WHERE etiqueta = ?'],
  },
  habilitaciones: {
    tabla: 'tipos_habilitacion',
    nombre: 'Habilitaciones del personal',
    detalle: { columna: 'normativa', nombre: 'Norma', opcional: true },
    usos: [
      'SELECT COUNT(*) FROM usuario_habilitaciones WHERE tipo = ?',
      'SELECT COUNT(*) FROM activo_habilitaciones WHERE tipo = ?',
      'SELECT COUNT(*) FROM calidad_auditorias WHERE habilitacion = ?',
      'SELECT COUNT(*) FROM norma_alcances WHERE habilitacion = ?',
    ],
  },
  tipologias: {
    tabla: 'tipologias_usuario',
    nombre: 'Tipologías de usuario',
    detalle: null,
    usos: [
      'SELECT COUNT(*) FROM usuarios WHERE tipologia = ?',
      'SELECT COUNT(*) FROM invitaciones WHERE tipologia = ?',
    ],
  },
  niveles_organizacion: {
    tabla: 'niveles_organizacion',
    nombre: 'Niveles de organización',
    detalle: null,
    usos: ['SELECT COUNT(*) FROM organizaciones WHERE nivel = ?'],
  },
} as const satisfies Record<string, Lista>;

export type NombreLista = keyof typeof LISTAS;
export const NOMBRES_LISTAS = Object.keys(LISTAS) as NombreLista[];

/** Una única consulta que suma todos los usos de un código. */
export const consultaUsos = (l: Lista): string => `SELECT ${l.usos.map((u) => `(${u})`).join(' + ')} AS n`;
