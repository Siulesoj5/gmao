import { sha256 } from '../../../shared/crypto.ts';

/**
 * Qué lleva el expediente de una orden. Cada consulta devuelve lo que se guardó (con los números de las personas y las
 * máquinas) y, en las columnas que empiezan por `v_`, cómo se enseña. La huella sale solo de lo primero: que alguien
 * cambie de nombre no cambia lo que pasó.
 *
 * Si cambia lo que entra en la huella hay que subir VERSION: las de antes dejan de poder compararse.
 */
export const VERSION = 1;
/** Lo añadido más tarde: mientras está vacío no entra en la huella, y así las órdenes ya cerradas siguen coincidiendo. */
const DESPUES: ReadonlySet<string> = new Set([
  'instrumento_id',
  'aprobado_por',
  'aprobado',
  'clase_hora_id',
  'respuesta',
  'queda',
  'queda_nota',
  'queda_orden_id',
  'tarea_id',
]);
export type Fila = Record<string, string | number | null>;
type Tipo = 'texto' | 'numero' | 'momento';
export interface Apartado {
  clave: string;
  nombre: string;
  /** ?1 es la orden. */
  sql: string;
  columnas: readonly (readonly [nombre: string, campo: string, tipo?: Tipo])[];
}
const PERSONA = (columna: string, alias = 'p') => `LEFT JOIN usuarios ${alias} ON ${alias}.id = ${columna}`;
const opcion = (columna: string, nombres: Record<string, string>) =>
  `CASE ${columna} ${Object.entries(nombres)
    .map(([k, v]) => `WHEN '${k}' THEN '${v}'`)
    .join(' ')} ELSE ${columna} END`;
const ESTADOS = {
  ...{ aviso: 'Aviso', pendiente: 'Pendiente', asignada: 'Asignada', en_curso: 'En curso', en_espera: 'En espera' },
  ...{ terminada: 'Terminada', cerrada: 'Cerrada', rechazada: 'Rechazada', cancelada: 'Cancelada' },
};

export const APARTADOS: readonly Apartado[] = [
  {
    ...{ clave: 'trabajo', nombre: 'El trabajo' },
    sql: `SELECT o.activo_id, o.tipo, o.titulo, o.descripcion, o.creada, o.inicio, o.fin, o.asignado_id,
        o.trabajo_realizado, o.horas_trabajo, o.horas_parada, o.modo, o.mecanismo, o.causa, o.deteccion,
        o.resultado_inspeccion, o.seguridad_confirmada, o.seguridad_confirmada_por, o.permiso_autorizado,
        o.permiso_autorizado_por, a.codigo || ' · ' || a.nombre AS v_maquina, p.nombre AS v_asignado,
        s.nombre AS v_seguridad, t.nombre AS v_permiso,
        ${opcion('o.resultado_inspeccion', { favorable: 'Favorable', condicionada: 'Condicionada', desfavorable: 'Desfavorable' })} AS v_inspeccion,
        NULLIF(trim(o.modo || ' ' || o.mecanismo || ' ' || o.causa || ' ' || o.deteccion), '') AS v_codigos
      FROM ordenes o JOIN activos a ON a.id = o.activo_id ${PERSONA('o.asignado_id')}
      ${PERSONA('o.seguridad_confirmada_por', 's')} ${PERSONA('o.permiso_autorizado_por', 't')} WHERE o.id = ?1`,
    columnas: [
      ['Máquina', 'v_maquina'],
      ['Qué pasaba', 'descripcion'],
      ['Creada', 'creada', 'momento'],
      ['Empezada', 'inicio', 'momento'],
      ['Terminada', 'fin', 'momento'],
      ['Quién la tenía', 'v_asignado'],
      ['Qué se hizo', 'trabajo_realizado'],
      ['Horas de trabajo', 'horas_trabajo', 'numero'],
      ['Horas de parada', 'horas_parada', 'numero'],
      ['Códigos de la avería', 'v_codigos'],
      ['Resultado de la inspección', 'v_inspeccion'],
      ['Seguridad confirmada', 'seguridad_confirmada', 'momento'],
      ['La confirmó', 'v_seguridad'],
      ['Permiso de trabajo', 'permiso_autorizado', 'momento'],
      ['Lo autorizó', 'v_permiso'],
    ],
  },
  {
    ...{ clave: 'tareas', nombre: 'Pasos y resultados' },
    sql: `SELECT x.posicion, x.texto, x.tipo, x.unidad, x.minimo, x.maximo, x.resultado, x.valor, x.comentario,
        NULLIF(x.respuesta, '') AS respuesta, NULLIF(x.queda, '') AS queda, NULLIF(x.queda_nota, '') AS queda_nota,
        x.queda_orden_id, CASE x.queda WHEN 'arreglado' THEN 'Se arregló en el momento'
          WHEN 'orden' THEN 'Sale la orden ' || x.queda_orden_id WHEN 'asi' THEN 'Se deja así: ' || x.queda_nota ELSE '' END AS v_queda,
        x.usuario_id, x.hecho, x.instrumento_id, it.codigo AS v_aparato, p.nombre AS v_usuario,
        ${opcion('x.resultado', { ok: 'Bien', mal: 'Mal', na: 'No aplica' })} AS v_resultado
      FROM orden_tareas x ${PERSONA('x.usuario_id')}
      LEFT JOIN instrumentos it ON it.id = x.instrumento_id WHERE x.orden_id = ?1 ORDER BY x.posicion, x.id`,
    columnas: [
      ['Paso', 'texto'],
      ['Resultado', 'v_resultado'],
      ['Medida', 'valor', 'numero'],
      ['Mínimo', 'minimo', 'numero'],
      ['Máximo', 'maximo', 'numero'],
      ['Unidad', 'unidad'],
      ['Medido con', 'v_aparato'],
      ['Respuesta', 'respuesta'],
      ['Qué se hace con lo que salió mal', 'v_queda'],
      ['Comentario', 'comentario'],
      ['Quién', 'v_usuario'],
      ['Cuándo', 'hecho', 'momento'],
    ],
  },
  {
    ...{ clave: 'tablas', nombre: 'Lo medido en cada punto' },
    sql: `SELECT x.fila, x.punto, x.columna, x.nombre, x.unidad, x.minimo, x.maximo, x.valor, x.texto, x.mal,
        t.posicion, t.texto AS v_paso, CASE x.mal WHEN 1 THEN 'Mal' ELSE 'Bien' END AS v_resultado
      FROM orden_tareas t JOIN orden_tarea_casillas x ON x.tarea_id = t.id WHERE t.orden_id = ?1
      ORDER BY t.posicion, x.id`,
    columnas: [
      ['Paso', 'v_paso'],
      ['Punto', 'punto'],
      ['Qué', 'nombre'],
      ['Medida', 'valor', 'numero'],
      ['Mínimo', 'minimo', 'numero'],
      ['Máximo', 'maximo', 'numero'],
      ['Unidad', 'unidad'],
      ['Respuesta', 'texto'],
      ['Resultado', 'v_resultado'],
    ],
  },
  {
    ...{ clave: 'documentos', nombre: 'Documentos con los que se hizo' },
    sql: `SELECT x.revision_id, r.numero, r.manifiesto, d.codigo AS v_codigo, d.titulo AS v_titulo
      FROM orden_documentos x JOIN documento_revisiones r ON r.id = x.revision_id
      JOIN documentos d ON d.id = r.documento_id WHERE x.orden_id = ?1 ORDER BY x.revision_id`,
    columnas: [
      ['Código', 'v_codigo'],
      ['Documento', 'v_titulo'],
      ['Revisión', 'numero', 'numero'],
    ],
  },
  {
    ...{ clave: 'partes', nombre: 'Quién trabajó' },
    sql: `SELECT x.usuario_id, x.fecha, x.horas, x.comentario, x.aprobado_por, x.aprobado, x.clase_hora_id, p.nombre AS v_usuario,
        v.nombre AS v_aprobado, ch.nombre AS v_clase
      FROM orden_partes x LEFT JOIN clases_hora ch ON ch.id = x.clase_hora_id ${PERSONA('x.usuario_id')} ${PERSONA('x.aprobado_por', 'v')} WHERE x.orden_id = ?1 ORDER BY x.fecha, x.id`,
    columnas: [
      ['Quién', 'v_usuario'],
      ['Día', 'fecha', 'momento'],
      ['Horas', 'horas', 'numero'],
      ['Qué horas eran', 'v_clase'],
      ['Comentario', 'comentario'],
      ['Las dio por buenas', 'v_aprobado'],
    ],
  },
  {
    ...{ clave: 'materiales', nombre: 'Material del almacén' },
    sql: `SELECT x.repuesto_id, x.lote_id, -x.cantidad AS cantidad, x.creado, x.usuario_id, r.codigo AS v_codigo,
        r.descripcion AS v_nombre, r.unidad AS v_unidad, l.codigo AS v_lote, p.nombre AS v_usuario
      FROM movimientos x JOIN repuestos r ON r.id = x.repuesto_id LEFT JOIN lotes l ON l.id = x.lote_id
      ${PERSONA('x.usuario_id')} WHERE x.orden_id = ?1 ORDER BY x.id`,
    columnas: [
      ['Código', 'v_codigo'],
      ['Artículo', 'v_nombre'],
      ['Cantidad', 'cantidad', 'numero'],
      ['Unidad', 'v_unidad'],
      ['Lote o serie', 'v_lote'],
      ['Quién', 'v_usuario'],
      ['Cuándo', 'creado', 'momento'],
    ],
  },
  {
    ...{ clave: 'controles', nombre: 'Controles de calidad' },
    sql: `SELECT x.id, x.estado, x.resultado, x.decision, x.motivo, x.decidido_por, x.decidido, c.nombre AS v_plan,
        p.nombre AS v_usuario,
        ${opcion('x.resultado', { conforme: 'Bien', no_conforme: 'Mal', indeterminado: 'No está claro' })} AS v_resultado,
        ${opcion('x.decision', { aceptado: 'Se acepta', parcial: 'Se acepta una parte', concesion: 'Se acepta así', rechazado: 'No se acepta' })} AS v_decision
      FROM controles x JOIN control_planes c ON c.id = x.plan_id ${PERSONA('x.decidido_por')}
      WHERE x.orden_id = ?1 AND x.estado <> 'anulado' ORDER BY x.id`,
    columnas: [
      ['Control', 'v_plan'],
      ['Cómo salió', 'v_resultado'],
      ['Qué se decidió', 'v_decision'],
      ['Por qué', 'motivo'],
      ['Quién', 'v_usuario'],
      ['Cuándo', 'decidido', 'momento'],
    ],
  },
  {
    ...{ clave: 'recepciones', nombre: 'Trabajo del proveedor' },
    sql: `SELECT x.proveedor_id, x.resultado, x.comprobado, x.falta, x.creado, x.creado_por, v.nombre AS v_proveedor,
        p.nombre AS v_usuario,
        ${opcion('x.resultado', { todo: 'Aceptado', parte: 'Aceptado en parte', rechazado: 'Rechazado' })} AS v_resultado
      FROM orden_recepciones x JOIN proveedores v ON v.id = x.proveedor_id ${PERSONA('x.creado_por')}
      WHERE x.orden_id = ?1 ORDER BY x.id`,
    columnas: [
      ['Proveedor', 'v_proveedor'],
      ['Cómo quedó', 'v_resultado'],
      ['Qué se comprobó', 'comprobado'],
      ['Qué faltaba', 'falta'],
      ['Quién lo miró', 'v_usuario'],
      ['Cuándo', 'creado', 'momento'],
    ],
  },
  {
    ...{ clave: 'archivos', nombre: 'Fotos y archivos' },
    sql: `SELECT x.id, x.nombre, x.huella, x.subido_por, x.creado, x.tarea_id, ot.texto AS v_paso, p.nombre AS v_usuario
      FROM adjuntos x LEFT JOIN orden_tareas ot ON ot.id = x.tarea_id ${PERSONA('x.subido_por')} WHERE x.entidad = 'orden' AND x.entidad_id = ?1 ORDER BY x.id`,
    columnas: [
      ['Archivo', 'nombre'],
      ['De qué paso', 'v_paso'],
      ['Quién lo subió', 'v_usuario'],
      ['Cuándo', 'creado', 'momento'],
      ['Huella (SHA-256)', 'huella'],
    ],
  },
  {
    ...{ clave: 'historial', nombre: 'Cómo ha ido' },
    sql: `SELECT x.de, x.a, x.usuario_id, x.comentario, x.creado, p.nombre AS v_usuario,
        ${opcion('x.a', ESTADOS)} AS v_estado
      FROM ordenes_historial x ${PERSONA('x.usuario_id')} WHERE x.orden_id = ?1 ORDER BY x.id`,
    columnas: [
      ['Cuándo', 'creado', 'momento'],
      ['Pasa a', 'v_estado'],
      ['Quién', 'v_usuario'],
      ['Comentario', 'comentario'],
    ],
  },
];

/** La huella de un apartado: lo guardado, siempre en el mismo orden y sin lo que solo es para enseñar. */
export const huellaDe = (filas: readonly Fila[]): Promise<string> =>
  sha256(
    JSON.stringify(
      filas.map((f) =>
        Object.keys(f)
          .filter((k) => !k.startsWith('v_') && !(DESPUES.has(k) && f[k] === null))
          .sort()
          .map((k) => [k, f[k]]),
      ),
    ),
  );
