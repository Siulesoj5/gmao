import { filtroActivos } from '../../../shared/acceso.ts';
import type { OpResponse } from '../../../shared/contract.ts';
import { correccionesDe } from '../../../shared/correcciones.ts';
import { fail } from '../../../shared/errors.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { leerOpciones } from '../../gamas/domain/pasos.ts';
import { leerTabla } from '../../gamas/domain/tabla.ts';
import { enDudaSql } from '../../instrumentos/infra/consultas.ts';
import { comprobarHabilitado } from '../../habilitaciones/infra/comprobar.ts';
import { VENCE } from '../../atencion/infra/plazos.ts';
import type { Cierre } from '../domain/cierre.ts';
import type { Estado } from '../domain/estados.ts';
import { casillasDe, enFilas } from './casillas.ts';
import { ARCHIVOS_PASO, FOTOS_PASO } from './pasos.ts';

export type FilaOrden = OpResponse<'getOrdenes'>[number];

/** Las etiquetas de la orden, por su nombre, en JSON. */
const ETIQUETAS = `(SELECT json_group_array(json_object('codigo', codigo, 'nombre', nombre)) FROM (
    SELECT e.codigo, e.nombre FROM orden_etiquetas x JOIN etiquetas_orden e ON e.codigo = x.etiqueta
    WHERE x.orden_id = o.id ORDER BY e.nombre))`;
type Leida = Omit<FilaOrden, 'etiquetas'> & { etiquetas: string };
const conEtiquetas = (o: Leida): FilaOrden => ({
  ...o,
  etiquetas: JSON.parse(o.etiquetas) as FilaOrden['etiquetas'],
});

const COLUMNAS = `o.id, o.activo_id, a.codigo AS activo_codigo, a.nombre AS activo_nombre, o.plan_id, o.tipo,
  o.prioridad, o.riesgo, ${VENCE} AS vence, o.estado, o.titulo, o.descripcion,
  ${ETIQUETAS} AS etiquetas, o.especialidad, o.solicitante_id, s.nombre AS solicitante,
  o.asignado_id, p.nombre AS asignado, o.creada, o.inicio, o.fin, o.trabajo_realizado, o.horas_trabajo,
  o.horas_parada, o.coste_materiales, o.elemento_id, o.modo, o.mecanismo, o.causa, o.deteccion,
  o.tipo_reparacion, tr.nombre AS tipo_reparacion_nombre, o.horas_uso_fallo,
  o.modalidad, o.proveedor_id, pr.nombre AS proveedor, o.coste_externo, o.punto_id,
  COALESCE((SELECT SUM(-m.cantidad * m.precio) FROM movimientos m WHERE m.orden_id = o.id), 0) AS coste_repuestos,
  o.maquina_parada, o.fecha_programada, o.horas_estimadas, o.gama_id, o.permiso, o.permiso_autorizado,
  o.seguridad_confirmada, o.resultado_inspeccion, pl.tipo_inspeccion, o.ejecucion, o.motivo_externalizacion,
  o.presupuesto_externo, o.gasto_aprobado, ga.nombre AS gasto_aprobado_por,
  o.gasto_aprobado_por AS gasto_aprobado_por_id,
  o.gasto_rechazado, gr.nombre AS gasto_rechazado_por, o.gasto_rechazado_por AS gasto_rechazado_por_id, o.gasto_rechazo_motivo,
  (SELECT COUNT(*) FROM orden_tareas t WHERE t.orden_id = o.id) AS tareas_total,
  (SELECT COUNT(*) FROM orden_tareas t WHERE t.orden_id = o.id AND t.resultado <> '') AS tareas_hechas`;

const DESDE = `FROM ordenes o JOIN activos a ON a.id = o.activo_id
  LEFT JOIN usuarios s ON s.id = o.solicitante_id LEFT JOIN usuarios p ON p.id = o.asignado_id
  LEFT JOIN proveedores pr ON pr.id = o.proveedor_id LEFT JOIN planes pl ON pl.id = o.plan_id
  LEFT JOIN tipos_reparacion tr ON tr.codigo = o.tipo_reparacion
  LEFT JOIN usuarios ga ON ga.id = o.gasto_aprobado_por LEFT JOIN usuarios gr ON gr.id = o.gasto_rechazado_por`;

export interface Filtro {
  estado?: string;
  tipo?: string;
  activoId?: number;
  /** Solo las que ha pedido, tiene asignadas o en las que ayuda esta persona. */
  de?: number;
  asignadoId?: number;
  /** Texto en el título o la descripción. */
  q?: string;
  /** El código de una etiqueta. */
  etiqueta?: string;
  /** Solo las que han tenido vida en el periodo: creadas antes de «hasta» y no terminadas antes de «desde». */
  desde?: string;
  hasta?: string;
}

/** Como mucho, las que devuelve la lista. La pantalla avisa al llegar al tope. */
export const MAX_ORDENES = 500;

const like = (t: string) => t.replace(/[\\%_]/g, (m) => `\\${m}`);

/** Quién mira: las órdenes son de la organización de su máquina. */
type Ambito = Pick<SessionUser, 'org' | 'activos'>;

export async function listarOrdenes(db: D1Database, f: Filtro, u: Ambito): Promise<FilaOrden[]> {
  const where: string[] = [filtroActivos(u)];
  const args: (string | number)[] = [];
  const y = (condicion: string, ...valores: (string | number)[]) => {
    where.push(condicion);
    args.push(...valores);
  };
  if (f.estado === 'abiertas') y("o.estado NOT IN ('cerrada', 'cancelada')");
  else if (f.estado) y('o.estado = ?', f.estado);
  if (f.activoId) y('o.activo_id = ?', f.activoId);
  if (f.tipo) y('o.tipo = ?', f.tipo);
  if (f.de)
    y(
      `(o.solicitante_id = ? OR o.asignado_id = ? OR EXISTS (
         SELECT 1 FROM orden_ayudantes x WHERE x.orden_id = o.id AND x.usuario_id = ?))`,
      f.de,
      f.de,
      f.de,
    );
  if (f.asignadoId) y('o.asignado_id = ?', f.asignadoId);
  if (f.etiqueta) y('EXISTS (SELECT 1 FROM orden_etiquetas x WHERE x.orden_id = o.id AND x.etiqueta = ?)', f.etiqueta);
  if (f.hasta) y('substr(o.creada, 1, 10) <= ?', f.hasta);
  if (f.desde) y('(o.fin IS NULL OR substr(o.fin, 1, 10) >= ?)', f.desde);
  if (f.q) y("(o.titulo LIKE ? ESCAPE '\\' OR o.descripcion LIKE ? ESCAPE '\\')", `%${like(f.q)}%`, `%${like(f.q)}%`);
  // Con el tope de 500, primero lo abierto (por prioridad) y después lo acabado más reciente: si se ordenara todo por
  // prioridad, las órdenes abiertas de prioridad baja se quedarían fuera detrás de cientos de cerradas.
  const sql = `SELECT ${COLUMNAS} ${DESDE} WHERE ${where.join(' AND ')}
    ORDER BY o.estado IN ('cerrada', 'cancelada'),
      CASE WHEN o.estado IN ('cerrada', 'cancelada') THEN 0 ELSE o.prioridad END, o.creada DESC
    LIMIT ${MAX_ORDENES}`;
  return (
    await db
      .prepare(sql)
      .bind(...args)
      .all<Leida>()
  ).results.map(conEtiquetas);
}

/** Una orden de una máquina que la persona puede ver; si no, como si no existiera. */
export async function buscarOrden(db: D1Database, id: number, u: Ambito): Promise<FilaOrden> {
  const o = await db
    .prepare(`SELECT ${COLUMNAS} ${DESDE} WHERE o.id = ? AND ${filtroActivos(u)}`)
    .bind(id)
    .first<Leida>();
  return o ? conEtiquetas(o) : fail(404, 'Esa orden no existe');
}

export async function historial(db: D1Database, id: number) {
  const { results } = await db
    .prepare(
      `SELECT h.de, h.a, h.comentario, h.creado, u.nombre AS usuario, h.usuario_id FROM ordenes_historial h
       LEFT JOIN usuarios u ON u.id = h.usuario_id WHERE h.orden_id = ? ORDER BY h.id`,
    )
    .bind(id)
    .all<OpResponse<'getOrdenesById'>['historial'][number]>();
  return results;
}

/** El último apunte del historial de la orden y los segundos que hace. */
export const ultimoCambio = (db: D1Database, ordenId: number) =>
  db
    .prepare(
      `SELECT de, a, usuario_id, creado, unixepoch('now') - unixepoch(creado) AS hace FROM ordenes_historial
       WHERE orden_id = ? ORDER BY id DESC LIMIT 1`,
    )
    .bind(ordenId)
    .first<{ de: Estado | null; a: Estado; usuario_id: number | null; creado: string; hace: number }>();

export const apunteHistorial = (
  db: D1Database,
  ordenId: number,
  usuarioId: number,
  de: Estado | null,
  a: Estado,
  comentario = '',
) =>
  db
    .prepare('INSERT INTO ordenes_historial (orden_id, usuario_id, de, a, comentario) VALUES (?, ?, ?, ?, ?)')
    .bind(ordenId, usuarioId, de, a, comentario);

/**
 * La persona a la que se asigna tiene que estar activa, ser de la organización, poder ejecutar órdenes y estar
 * habilitada para la máquina (habilitaciones por persona y máquina).
 */
export async function comprobarAsignable(
  db: D1Database,
  id: number,
  donde: { org: number; activoId: number },
): Promise<void> {
  const p = await db
    .prepare(
      `SELECT 1 FROM usuarios u JOIN relaciones r ON r.usuario_id = u.id
       WHERE u.id = ? AND u.activo = 1 AND u.tecnica = 0 AND r.organizacion_id = ? AND r.estado = 'activa'
         AND (r.hasta IS NULL OR r.hasta > datetime('now')) AND r.rol IN ('tecnico', 'responsable', 'administrador')`,
    )
    .bind(id, donde.org)
    .first();
  if (!p) fail(400, 'Solo se puede asignar a técnicos o responsables activos de esta organización');
  await comprobarHabilitado(db, donde.activoId, id, new Date().toISOString().slice(0, 10));
}

/** Los códigos del cierre existen y el elemento es de la clase de equipo de ese activo. */
export async function comprobarCodigos(db: D1Database, activoId: number, c: Cierre): Promise<void> {
  const existe = async (tabla: string, codigo: string | null, nombre: string) => {
    if (codigo && !(await db.prepare(`SELECT 1 FROM ${tabla} WHERE codigo = ? AND activo = 1`).bind(codigo).first())) {
      fail(400, `${nombre} no existe en la codificación de averías o está dado de baja`);
    }
  };
  if (
    c.proveedor_id !== null &&
    !(await db.prepare('SELECT 1 FROM proveedores WHERE id = ?').bind(c.proveedor_id).first())
  ) {
    fail(400, 'Ese proveedor no existe');
  }
  await existe('tax_modos', c.modo, 'Ese modo de fallo');
  await existe('tax_mecanismos', c.mecanismo, 'Ese mecanismo');
  await existe('tax_causas', c.causa, 'Esa causa');
  await existe('tax_deteccion', c.deteccion, 'Ese método de detección');
  await existe('tipos_reparacion', c.tipo_reparacion, 'Ese tipo de reparación');
  if (c.elemento_id !== null) {
    const ok = await db
      .prepare(
        `SELECT 1 FROM tax_elementos e JOIN tax_subunidades s ON s.id = e.subunidad_id
         JOIN activos a ON a.clase_id = s.clase_id WHERE e.id = ? AND a.id = ? AND e.activo = 1`,
      )
      .bind(c.elemento_id, activoId)
      .first();
    if (!ok) fail(400, 'Ese elemento no es de la clase de equipo de esta máquina');
  }
}

/** Los repuestos sacados del almacén para la orden, sumados por repuesto y almacén (lo devuelto ya está restado). */
export async function materiales(db: D1Database, ordenId: number) {
  const { results } = await db
    .prepare(
      `SELECT m.repuesto_id, r.codigo, r.descripcion, r.unidad, m.almacen_id, a.codigo AS almacen,
         m.lote_id, l.codigo AS lote, round(SUM(-m.cantidad), 4) AS cantidad, round(SUM(-m.cantidad * m.precio), 2) AS coste
       FROM movimientos m JOIN repuestos r ON r.id = m.repuesto_id JOIN almacenes a ON a.id = m.almacen_id
         LEFT JOIN lotes l ON l.id = m.lote_id
       WHERE m.orden_id = ? GROUP BY m.repuesto_id, m.almacen_id, m.lote_id HAVING round(SUM(-m.cantidad), 4) != 0
       ORDER BY r.codigo`,
    )
    .bind(ordenId)
    .all<OpResponse<'getOrdenesById'>['materiales'][number]>();
  return results;
}

/** ¿Ayuda esta persona en la orden (sin ser la asignada)? */
export async function esAyudante(db: D1Database, ordenId: number, usuarioId: number): Promise<boolean> {
  return Boolean(
    await db
      .prepare('SELECT 1 FROM orden_ayudantes WHERE orden_id = ? AND usuario_id = ?')
      .bind(ordenId, usuarioId)
      .first(),
  );
}

/** Lo que acompaña a la orden en su ficha: checklist, partes de horas, ayudantes, reservas y la seguridad. */
export async function detalleOrden(db: D1Database, o: FilaOrden) {
  type D = OpResponse<'getOrdenesById'>;
  const [tareas, partes, ayudantes, reservas, riesgos, activo, correcciones, casillas] = await Promise.all([
    db
      .prepare(
        `SELECT t.id, t.posicion, t.texto, t.tipo, t.unidad, t.minimo, t.maximo, t.apartado, t.ayuda, t.opcional,
           t.exige_foto, t.opciones, t.si_paso, t.si_es, t.respuesta, ${FOTOS_PASO} AS fotos,
           ${ARCHIVOS_PASO} AS archivos, t.firma_otro, t.tabla, t.resultado, t.valor, t.comentario,
           u.nombre AS usuario, t.usuario_id, t.hecho, t.exige_aparato, t.instrumento_id, i.codigo AS instrumento,
           t.queda, t.queda_nota, t.queda_orden_id, q.nombre AS queda_usuario,
           ${enDudaSql('tarea_id', 't.id')} AS en_duda
         FROM orden_tareas t LEFT JOIN usuarios u ON u.id = t.usuario_id LEFT JOIN usuarios q ON q.id = t.queda_usuario_id
         LEFT JOIN instrumentos i ON i.id = t.instrumento_id
         WHERE t.orden_id = ? ORDER BY t.posicion, t.id`,
      )
      .bind(o.id)
      .all<Omit<D['tareas'][number], 'opciones' | 'tabla' | 'filas'> & { opciones: string; tabla: string }>(),
    db
      .prepare(
        `SELECT p.id, p.usuario_id, u.nombre AS usuario, p.fecha, p.horas, p.comentario, p.aprobado,
           v.nombre AS aprobado_por, ch.nombre AS clase FROM orden_partes p JOIN usuarios u ON u.id = p.usuario_id
         LEFT JOIN clases_hora ch ON ch.id = p.clase_hora_id
         LEFT JOIN usuarios v ON v.id = p.aprobado_por WHERE p.orden_id = ? ORDER BY p.fecha, p.id`,
      )
      .bind(o.id)
      .all<D['partes'][number]>(),
    db
      .prepare(
        `SELECT u.id, u.nombre FROM orden_ayudantes x JOIN usuarios u ON u.id = x.usuario_id
         WHERE x.orden_id = ? ORDER BY u.nombre`,
      )
      .bind(o.id)
      .all<D['ayudantes'][number]>(),
    db
      .prepare(
        `SELECT x.repuesto_id, r.codigo, r.descripcion, r.unidad, x.cantidad, q.codigo AS en_lugar_de,
           COALESCE((SELECT SUM(-m.cantidad) FROM movimientos m WHERE m.orden_id = x.orden_id
             AND m.repuesto_id = x.repuesto_id), 0) AS sacada
         FROM orden_reservas x JOIN repuestos r ON r.id = x.repuesto_id LEFT JOIN repuestos q ON q.id = x.en_lugar_de
         WHERE x.orden_id = ? ORDER BY r.codigo`,
      )
      .bind(o.id)
      .all<D['reservas'][number]>(),
    db
      .prepare(
        `SELECT r.codigo, r.nombre FROM activo_riesgos x JOIN riesgos r ON r.codigo = x.riesgo
         WHERE x.activo_id = ? ORDER BY r.nombre`,
      )
      .bind(o.activo_id)
      .all<{ codigo: string; nombre: string }>(),
    db
      .prepare('SELECT consignacion, epis FROM activos WHERE id = ?')
      .bind(o.activo_id)
      .first<{ consignacion: string; epis: string }>(),
    correccionesDe(db, 'orden_id', o.id),
    casillasDe(db, o.id),
  ]);
  const quien = (col: 'permiso_autorizado_por' | 'seguridad_confirmada_por') =>
    db
      .prepare(`SELECT u.id, u.nombre FROM ordenes o JOIN usuarios u ON u.id = o.${col} WHERE o.id = ?`)
      .bind(o.id)
      .first<{ id: number; nombre: string }>();
  const [confirmo, autorizo] = await Promise.all([quien('seguridad_confirmada_por'), quien('permiso_autorizado_por')]);
  return {
    tareas: tareas.results.map((t) => ({
      ...t,
      opciones: leerOpciones(t.opciones),
      tabla: leerTabla(t.tabla),
      filas: enFilas(casillas, t.id),
    })),
    partes: partes.results,
    correcciones,
    ayudantes: ayudantes.results,
    reservas: reservas.results,
    seguridad: {
      riesgos: riesgos.results,
      consignacion: activo?.consignacion ?? '',
      epis: activo?.epis ?? '',
      confirmada_por: confirmo?.nombre ?? null,
      confirmada_por_id: confirmo?.id ?? null,
      permiso_autorizado_por: autorizo?.nombre ?? null,
      permiso_autorizado_por_id: autorizo?.id ?? null,
    },
  };
}

/** ¿Hay que confirmar la seguridad antes de empezar? Sí, si la máquina tiene riesgos o procedimiento de consignación. */
export async function pideSeguridad(db: D1Database, activoId: number): Promise<boolean> {
  const r = await db
    .prepare(
      `SELECT (consignacion <> '' OR epis <> '' OR EXISTS (SELECT 1 FROM activo_riesgos WHERE activo_id = ?)) AS pide
       FROM activos WHERE id = ?`,
    )
    .bind(activoId, activoId)
    .first<{ pide: number }>();
  return Boolean(r?.pide);
}
