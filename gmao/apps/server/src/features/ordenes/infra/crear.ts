import { fail } from '../../../shared/errors.ts';
import { nowStamp } from '../../../shared/http.ts';
import { sentenciasPlazos, vencimientosLaborales } from '../../atencion/infra/plazos.ts';
import { COLUMNAS_PASO } from '../../gamas/domain/pasos.ts';
import { type DatosAviso, sentenciasAviso } from './que-se-nota.ts';
import type { Estado } from '../domain/estados.ts';

/** Lo necesario para crear una orden. Los campos que faltan toman su valor por defecto de la tabla. */
export interface NuevaOrden {
  activo_id: number;
  tipo: string;
  prioridad: number;
  estado: Estado;
  titulo: string;
  descripcion?: string;
  especialidad?: string;
  solicitante_id?: number | null;
  asignado_id?: number | null;
  horas_uso_fallo?: number | null;
  modalidad: string;
  plan_id?: number | null;
  /** El día que tocaba el plan y el último en que vale hacerlo. */
  plan_plazo?: { toca: string; limite: string };
  punto_id?: number | null;
  gama_id?: number | null;
  maquina_parada?: boolean;
  /** Hay peligro para alguien o para el medio ambiente. */
  riesgo?: boolean;
  estado_observado?: string;
  detectada?: string | null;
  fecha_programada?: string | null;
  horas_estimadas?: number | null;
  permiso?: string;
  /** Lo que se nota, a qué afecta y a qué otras máquinas. */
  aviso?: DatosAviso;
  /** Quien lo apunta, cuando no es quien avisó: cómo se lo dijeron y quién, si no tiene cuenta. */
  apunta?: { usuario: number; canal: string; quien: string };
  /** Comentario del primer apunte del historial. */
  comentario?: string;
}

/** Comprueba que la gama existe y está en uso, y devuelve sus horas estimadas. */
/** La gama existe y está en uso, o es la que ya tenía el plan (`actual`) aunque se haya dado de baja. */
export async function comprobarGama(
  db: D1Database,
  id: number | null,
  actual: number | null = null,
): Promise<{ horas: number | null } | null> {
  if (id === null) return null;
  const g = await db
    .prepare('SELECT horas_estimadas FROM gamas WHERE id = ? AND (activo = 1 OR id = ?)')
    .bind(id, actual)
    .first<{ horas_estimadas: number | null }>();
  return g ? { horas: g.horas_estimadas } : fail(400, 'Esa gama no existe o está dada de baja');
}

/** Los plazos que solo cuentan el horario del taller. Solo los tienen las averías. */
export const laboralesDe = async (db: D1Database, o: { tipo: string; activo_id: number }): Promise<string> =>
  o.tipo === 'correctiva' ? vencimientosLaborales(db, o.activo_id, nowStamp()) : '[]';

/**
 * Crea la orden con su primer apunte del historial y, si tiene gama, copia sus tareas (el checklist) y reserva sus
 * repuestos. Si la máquina queda parada, la marca como parada. Devuelve el id.
 */
export async function crearOrden(db: D1Database, o: NuevaOrden): Promise<number> {
  const [fila] = await db.batch<{ id: number }>(sentenciasCrearOrden(db, o, await laboralesDe(db, o)));
  return fila!.results[0]!.id;
}

/**
 * Las sentencias que crean la orden, para meterlas en un `batch`: van en una transacción, así que no queda una orden a
 * medias (sin historial o sin las tareas de su gama). La primera devuelve el id.
 */
export function sentenciasCrearOrden(db: D1Database, o: NuevaOrden, laborales = '[]'): D1PreparedStatement[] {
  const crear = db
    .prepare(
      `INSERT INTO ordenes (activo_id, tipo, prioridad, estado, titulo, descripcion, especialidad, solicitante_id,
         asignado_id, horas_uso_fallo, modalidad, plan_id, punto_id, gama_id, maquina_parada, fecha_programada,
         horas_estimadas, permiso, estado_observado, detectada, riesgo, plan_toca, plan_limite, plan_version)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, (SELECT version FROM planes WHERE id = ?)) RETURNING id`,
    )
    .bind(
      o.activo_id,
      o.tipo,
      o.prioridad,
      o.estado,
      o.titulo,
      o.descripcion ?? '',
      o.especialidad ?? '',
      o.solicitante_id ?? null,
      o.asignado_id ?? null,
      o.horas_uso_fallo ?? null,
      o.modalidad,
      o.plan_id ?? null,
      o.punto_id ?? null,
      o.gama_id ?? null,
      o.maquina_parada ? 1 : 0,
      o.fecha_programada ?? null,
      o.horas_estimadas ?? null,
      o.permiso ?? '',
      o.estado_observado ?? '',
      o.detectada ?? null,
      o.riesgo ? 1 : 0,
      o.plan_plazo?.toca ?? null,
      o.plan_plazo?.limite ?? null,
      o.plan_id ?? null,
    );
  // El id de la orden que acaba de crear la primera sentencia: es el mayor, porque nunca se reutilizan.
  const id = '(SELECT MAX(id) FROM ordenes)';
  const stmts: D1PreparedStatement[] = [
    crear,
    db
      .prepare(`INSERT INTO ordenes_historial (orden_id, usuario_id, de, a, comentario) VALUES (${id}, ?, NULL, ?, ?)`)
      .bind(o.apunta?.usuario ?? o.solicitante_id ?? null, o.estado, o.comentario ?? ''),
  ];
  if (o.tipo === 'correctiva') stmts.push(...sentenciasPlazos(db, id, laborales));
  if (o.aviso) {
    const usuario = o.apunta?.usuario ?? o.solicitante_id ?? 0;
    stmts.push(...sentenciasAviso(db, id, o.aviso, { de: 'aviso', usuario }));
    if (o.apunta)
      stmts.push(
        db
          .prepare(`UPDATE orden_avisos SET canal = ?, quien = ?, apuntado_por = ? WHERE orden_id = ${id}`)
          .bind(o.apunta.canal, o.apunta.quien, usuario),
      );
  }
  if (o.gama_id) {
    stmts.push(
      db
        .prepare(
          `INSERT INTO orden_tareas (orden_id, ${COLUMNAS_PASO}, si_paso, si_es)
           SELECT ${id}, ${COLUMNAS_PASO}, si_paso, si_es FROM gama_tareas WHERE gama_id = ?`,
        )
        .bind(o.gama_id),
      db
        .prepare(
          `INSERT INTO orden_reservas (orden_id, repuesto_id, cantidad)
           SELECT ${id}, repuesto_id, cantidad FROM gama_repuestos WHERE gama_id = ?`,
        )
        .bind(o.gama_id),
    );
  }
  if (o.maquina_parada) {
    stmts.push(
      db.prepare("UPDATE activos SET estado = 'parada' WHERE id = ? AND estado = 'servicio'").bind(o.activo_id),
    );
  }
  return stmts;
}

/**
 * Cuando una orden con la máquina parada se termina o se cancela, la máquina vuelve a «servicio» si no queda otra
 * orden abierta que la tenga parada.
 */
export const sentenciaVolverAServicio = (db: D1Database, ordenId: number, activoId: number) =>
  db
    .prepare(
      `UPDATE activos SET estado = 'servicio' WHERE id = ? AND estado = 'parada' AND NOT EXISTS (
         SELECT 1 FROM ordenes WHERE activo_id = ? AND id <> ? AND maquina_parada = 1
           AND estado NOT IN ('terminada', 'cerrada', 'cancelada'))`,
    )
    .bind(activoId, activoId, ordenId);
