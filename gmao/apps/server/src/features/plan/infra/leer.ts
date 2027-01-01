import { filtroActivos, orgDe } from '../../../shared/acceso.ts';
import type { OpResponse } from '../../../shared/contract.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { jornadas } from '../../turnos/infra/consultas.ts';
import { ajustesDe } from '../../organizaciones/infra/ajustes.ts';
import { lectorDeFaltas } from '../../habilitaciones/infra/comprobar.ts';
import { faltaAprobarGasto } from '../../ordenes/domain/externos.ts';
import { semanasAcordadas } from '../../ordenes/infra/fechas.ts';
import { visitasEntre } from '../../servicios/infra/visitas.ts';
import { cuandoLlega, type EnCamino, type Hueco } from '../domain/material.ts';
import { queFalta } from '../domain/semana.ts';
import { capacidadDiaria, semanasDeCartera } from '../domain/carga.ts';

/** Para las órdenes a las que les falta material, el día en que llega lo que les falta. */
async function llegadas(db: D1Database, org: number, ordenes: number[]): Promise<Map<number, string | null>> {
  const [{ results: huecos }, { results: pedidos }] = await Promise.all([
    db
      .prepare(
        `SELECT orden_id, repuesto_id, quiere - hay AS falta FROM (
           SELECT x.orden_id, x.repuesto_id,
             x.cantidad - COALESCE((SELECT SUM(-m.cantidad) FROM movimientos m
               WHERE m.orden_id = x.orden_id AND m.repuesto_id = x.repuesto_id), 0) AS quiere,
             COALESCE((SELECT SUM(e.cantidad) FROM existencias e JOIN almacenes al ON al.id = e.almacen_id
               WHERE e.repuesto_id = x.repuesto_id AND al.organizacion_id = ?1), 0) AS hay
           FROM orden_reservas x WHERE x.orden_id IN (SELECT value FROM json_each(?2)))
         WHERE quiere > hay`,
      )
      .bind(org, JSON.stringify(ordenes))
      .all<Hueco>(),
    db
      .prepare(
        `SELECT l.repuesto_id, substr(p.fecha_prevista, 1, 10) AS dia, l.cantidad - l.recibida AS cantidad
         FROM pedidos p JOIN pedido_lineas l ON l.pedido_id = p.id
         WHERE p.organizacion_id = ? AND p.estado IN ('pedido', 'parcial') AND l.recibida < l.cantidad`,
      )
      .bind(org)
      .all<EnCamino>(),
  ]);
  return cuandoLlega(huecos, pedidos);
}

/** El plan de un periodo: personas con sus horas, órdenes abiertas y ventanas de parada. */
export async function leerPlan(
  db: D1Database,
  u: SessionUser,
  desde: string,
  hasta: string,
): Promise<OpResponse<'getPlan'>> {
  const org = orgDe(u);
  const { results: personas } = await db
    .prepare(
      `SELECT u.id, u.nombre, u.especialidad, u.horas_semana FROM usuarios u JOIN relaciones r ON r.usuario_id = u.id
       WHERE u.activo = 1 AND u.tecnica = 0 AND r.organizacion_id = ? AND r.estado = 'activa'
         AND (r.hasta IS NULL OR r.hasta > datetime('now')) AND r.rol IN ('tecnico', 'responsable', 'administrador')
       ORDER BY r.rol = 'tecnico' DESC, u.nombre`,
    )
    .bind(org)
    .all<{ id: number; nombre: string; especialidad: string; horas_semana: number }>();
  const { results: filas } = await db
    .prepare(
      `SELECT o.id, o.titulo, o.tipo, o.modalidad, o.prioridad, o.estado, o.especialidad, o.activo_id,
         a.codigo AS activo_codigo, a.criticidad, o.asignado_id, o.fecha_programada, o.horas_estimadas,
         o.maquina_parada, o.creada, o.permiso, o.permiso_autorizado,
         o.ejecucion, o.presupuesto_externo, o.gasto_aprobado,
         substr(COALESCE((SELECT MIN(h.vence) FROM orden_plazos h WHERE h.orden_id = o.id AND h.hito = 'resolver'
           AND h.sustituido IS NULL), o.plan_limite), 1, 10) AS limite,
         (SELECT q.nombre FROM parada_trabajos t JOIN paradas q ON q.id = t.parada_id
           WHERE t.orden_id = o.id AND q.estado = 'acordada') AS parada,
         (SELECT COUNT(*) FROM orden_frenos f WHERE f.orden_id = o.id AND f.resuelto IS NULL) AS frenos,
         (SELECT COUNT(*) FROM orden_frenos f WHERE f.orden_id = o.id AND f.resuelto IS NULL AND f.que = 'seguridad')
           AS frenos_seguridad,
         (SELECT SUM(v.estado = 'propuesta') > 0 AND SUM(v.estado = 'confirmada') = 0 FROM visitas_proveedor v
           WHERE v.orden_id = o.id AND v.dia >= date('now')) AS sin_visita,
         (SELECT COUNT(*) FROM orden_reservas x WHERE x.orden_id = o.id
           AND x.cantidad - COALESCE((SELECT SUM(-m.cantidad) FROM movimientos m
             WHERE m.orden_id = x.orden_id AND m.repuesto_id = x.repuesto_id), 0)
             > COALESCE((SELECT SUM(e.cantidad) FROM existencias e JOIN almacenes al ON al.id = e.almacen_id
               WHERE e.repuesto_id = x.repuesto_id AND al.organizacion_id = a.organizacion_id), 0)) AS sin_material
       FROM ordenes o JOIN activos a ON a.id = o.activo_id
       WHERE o.estado IN ('pendiente', 'asignada', 'en_curso', 'en_espera') AND ${filtroActivos(u)}
         AND (o.fecha_programada IS NULL OR o.fecha_programada < ? OR o.fecha_programada BETWEEN ? AND ?)
       ORDER BY o.prioridad, limite IS NULL, limite, a.criticidad, o.creada, o.id`,
    )
    .bind(desde, desde, hasta)
    .all<{
      id: number;
      titulo: string;
      tipo: 'correctiva' | 'preventiva' | 'mejora';
      modalidad: string;
      prioridad: number;
      estado: 'pendiente' | 'asignada' | 'en_curso' | 'en_espera';
      especialidad: string;
      activo_id: number;
      activo_codigo: string;
      criticidad: 'A' | 'B' | 'C';
      asignado_id: number | null;
      fecha_programada: string | null;
      horas_estimadas: number | null;
      maquina_parada: 0 | 1;
      creada: string;
      permiso: string;
      permiso_autorizado: string | null;
      ejecucion: 'interna' | 'externa' | 'mixta';
      presupuesto_externo: number | null;
      gasto_aprobado: string | null;
      limite: string | null;
      parada: string | null;
      frenos: number;
      frenos_seguridad: number;
      sin_visita: number | null;
      sin_material: number;
    }>();
  const ajustes = await ajustesDe(db, org);
  const umbral = Number(ajustes.umbral_aprobacion_gasto) || 0;
  const sinMaterial = filas.filter((o) => o.sin_material).map((o) => o.id);
  const llega = sinMaterial.length ? await llegadas(db, org, sinMaterial) : new Map<number, string | null>();
  const hoy = new Date().toISOString().slice(0, 10);
  const conPersona = filas.filter((o) => o.asignado_id !== null && o.fecha_programada !== null);
  const leFalta = await lectorDeFaltas(
    db,
    [...new Set(conPersona.map((o) => o.activo_id))],
    [...new Set(conPersona.map((o) => o.asignado_id!))],
    hoy,
  );
  /** Lo obligatorio que le faltará a quien la tiene el día en que toca (o hoy, si ya ha pasado). */
  const papeles = (o: Pick<(typeof filas)[number], 'activo_id' | 'asignado_id' | 'fecha_programada'>): string[] =>
    o.asignado_id === null || o.fecha_programada === null
      ? []
      : leFalta(o.activo_id, o.asignado_id, o.fecha_programada < hoy ? hoy : o.fecha_programada);
  const ordenes = filas.map(({ ejecucion, presupuesto_externo, gasto_aprobado, ...fila }) => {
    const { frenos, frenos_seguridad, sin_material, sin_visita, ...o } = fila;
    const le_falta = papeles(fila);
    return {
      ...o,
      material_llega: llega.get(o.id) ?? null,
      le_falta,
      falta: queFalta({
        ...{ ...o, frenos, frenos_seguridad, sin_material },
        sin_visita: sin_visita ?? 0,
        sin_habilitar: le_falta.length > 0,
        sin_gasto: faltaAprobarGasto({ ejecucion, presupuesto_externo, gasto_aprobado }, umbral),
      }),
    };
  });
  const { results: ventanas } = await db
    .prepare(
      `SELECT v.id, v.activo_id, a.codigo AS activo_codigo, v.desde, v.hasta, v.motivo, v.parada_id FROM ventanas_parada v
       LEFT JOIN activos a ON a.id = v.activo_id
       WHERE v.organizacion_id = ? AND substr(v.hasta, 1, 10) >= ? AND substr(v.desde, 1, 10) <= ? ORDER BY v.desde`,
    )
    .bind(org, desde, hasta)
    .all<{
      id: number;
      activo_id: number | null;
      activo_codigo: string | null;
      desde: string;
      hasta: string;
      motivo: string;
      parada_id: number | null;
    }>();
  const { results: recuentos } = await db
    .prepare(
      `SELECT j.id, x.id AS inventario_id, x.nombre AS inventario, j.dia, al.nombre AS almacen, j.zona,
         x.estado = 'cerrado' OR EXISTS (SELECT 1 FROM recuentos r WHERE r.id = j.recuento_id AND r.estado <> 'abierto')
           AS hecho
       FROM almacen_jornadas j JOIN almacen_inventarios x ON x.id = j.inventario_id JOIN almacenes al ON al.id = j.almacen_id
       WHERE x.organizacion_id = ? AND j.dia BETWEEN ? AND ? ORDER BY j.dia, al.nombre, j.zona`,
    )
    .bind(org, desde, hasta)
    .all<Omit<OpResponse<'getPlan'>['recuentos'][number], 'hecho'> & { hecho: number }>();
  const pendientes = await db
    .prepare(
      `SELECT COALESCE(SUM(horas_estimadas), 0) AS horas, SUM(horas_estimadas IS NULL) AS sin_estimar, COUNT(*) AS n
       FROM ordenes o JOIN activos a ON a.id = o.activo_id
       WHERE o.estado IN ('pendiente', 'asignada', 'en_curso', 'en_espera') AND ${filtroActivos(u)}`,
    )
    .first<{ horas: number; sin_estimar: number | null; n: number }>();
  const dias = await jornadas(db, org, personas, desde, hasta);
  const capacidad = personas.reduce((s, p) => s + p.horas_semana, 0);
  return {
    desde,
    hasta,
    personas: personas.map((p) => ({
      ...{ ...p, horas_dia: capacidadDiaria(p.horas_semana) },
      dias: dias.get(p.id)!.map(({ dia, horas, libres, motivo }) => ({ dia, horas, libres, motivo })),
    })),
    ordenes,
    reserva: Number(ajustes.hueco_urgencias) || 0,
    acordadas: await semanasAcordadas(db, org),
    ventanas,
    recuentos: recuentos.map((r) => ({ ...r, hecho: !!r.hecho })),
    visitas: await visitasEntre(db, u, desde, hasta),
    cartera: {
      ordenes: pendientes?.n ?? 0,
      horas: Math.round((pendientes?.horas ?? 0) * 100) / 100,
      sin_estimar: pendientes?.sin_estimar ?? 0,
      capacidad_semanal: capacidad,
      semanas: semanasDeCartera(pendientes?.horas ?? 0, capacidad),
    },
  };
}
