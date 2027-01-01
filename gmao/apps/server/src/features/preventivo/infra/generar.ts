import { estadoPunto, type Lectura, ordenNecesaria, type PuntoCondicion } from '../domain/condicion.ts';
import { COLUMNAS_VENCIMIENTO, hayQueEmitir, type PlanVencimiento, plazoDe } from '../domain/vencimiento.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { sentenciasCrearOrden } from '../../ordenes/infra/crear.ts';
import { type Emision, repartoDe, sentenciaProponer } from './propuestas.ts';
import { esperanAOtra } from './cubre.ts';
import { ponerVigentes } from './versiones.ts';
import { notificar, sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';

/** Solo se generan órdenes en las organizaciones en uso (en prueba o activas), no en las suspendidas o de baja. */
const EN_USO = "a.organizacion_id IN (SELECT id FROM organizaciones WHERE estado IN ('prueba', 'activa'))";

interface PlanParaGenerar extends PlanVencimiento {
  id: number;
  activo_id: number;
  titulo: string;
  instrucciones: string;
  especialidad: string;
  horas_uso: number;
  gama_id: number | null;
  horas_gama: number | null;
  tipo_inspeccion: string | null;
  emision: Emision | null;
  organizacion_id: number;
}

/**
 * Crea una orden preventiva por cada plan activo que ya toca y que no tiene otra orden abierta: «pendiente» o, si hay
 * que aceptarla antes, como propuesta (ver `propuestas.ts`).
 * La llaman la tarea programada (cada hora, en todas las organizaciones) y el botón «Generar ahora» del responsable
 * (solo en la suya, `org`). Devuelve cuántas ha creado.
 */
export async function generarPreventivas(
  db: D1Database,
  hoy: string,
  org?: number,
  /** Solo este plan y, si `aunqueNoToque`, aunque no le toque todavía («Generar la orden ahora»). */
  solo?: { plan: number; aunqueNoToque: boolean },
): Promise<number> {
  await ponerVigentes(db);
  const { results } = await db
    .prepare(
      `SELECT p.id, p.activo_id, p.titulo, p.instrucciones, p.especialidad, ${COLUMNAS_VENCIMIENTO},
         a.horas_uso, p.gama_id, g.horas_estimadas AS horas_gama, p.tipo_inspeccion,
         p.emision, a.organizacion_id
       FROM planes p JOIN activos a ON a.id = p.activo_id LEFT JOIN gamas g ON g.id = p.gama_id
       WHERE p.activo = 1 AND a.estado != 'baja' AND ${EN_USO} AND (? IS NULL OR a.organizacion_id = ?)
         AND (? IS NULL OR p.id = ?)
         AND NOT EXISTS (SELECT 1 FROM plan_sustituciones s WHERE s.plan_id = p.id AND s.decision = '')
         AND NOT EXISTS (
         SELECT 1 FROM ordenes o WHERE o.plan_id = p.id AND o.estado NOT IN ('cerrada', 'cancelada'))`,
    )
    .bind(org ?? null, org ?? null, solo?.plan ?? null, solo?.plan ?? null)
    .all<PlanParaGenerar>();
  const tocan = results.filter((p) => solo?.aunqueNoToque || hayQueEmitir(p, p.horas_uso, hoy));
  // Si la revisión grande que ya lo incluye está en marcha, la pequeña espera a que se haga.
  const esperan = solo?.aunqueNoToque ? new Set<number>() : await esperanAOtra(db, tocan, hoy);
  const toca = tocan.filter((p) => !esperan.has(p.id));
  // Todas en un lote: cada orden copia las tareas y los repuestos de su gama, y o se crean todas o ninguna.
  const reparto = toca.length && !solo?.aunqueNoToque ? await repartoDe(db, hoy) : () => null;
  const conReparto = toca.map((p) => ({ ...p, por: p.tipo_inspeccion ? null : reparto(p.organizacion_id, p.emision) }));
  const stmts = conReparto.flatMap((p) => [
    ...sentenciasCrearOrden(db, {
      activo_id: p.activo_id,
      plan_id: p.id,
      plan_plazo: plazoDe(p, p.horas_uso, hoy),
      tipo: 'preventiva',
      prioridad: p.tipo_inspeccion ? 2 : 3,
      estado: p.por ? 'aviso' : 'pendiente',
      titulo: p.titulo,
      descripcion: p.instrucciones,
      especialidad: p.especialidad,
      modalidad: 'sistematico',
      gama_id: p.gama_id,
      horas_estimadas: p.horas_gama,
      comentario: p.tipo_inspeccion
        ? 'Generada por la inspección obligatoria'
        : p.por
          ? 'Propuesta por el plan preventivo'
          : 'Generada por el plan preventivo',
    }),
    ...(p.por ? [sentenciaProponer(db, p.por)] : []),
  ]);
  const proponen = new Map<number, string[]>();
  for (const p of conReparto)
    if (p.por) proponen.set(p.organizacion_id, [...(proponen.get(p.organizacion_id) ?? []), p.titulo]);
  for (const [organizacion, suyas] of proponen)
    stmts.push(
      ...sentenciasNotificar(db, {
        ...{ para: 'ordenes.planificar', organizacion, tipo: 'plan', enlace: '/preventivo' },
        texto:
          suyas.length === 1
            ? `Una propuesta de mantenimiento por aceptar: ${suyas[0]}`
            : `${suyas.length} propuestas de mantenimiento por aceptar`,
      }),
    );
  // Otra ejecución a la vez (la tarea de cada hora y el botón) puede haber creado ya alguna: entonces no se crea ninguna.
  const sinOrden = exigir(
    db,
    `NOT EXISTS (SELECT 1 FROM ordenes WHERE plan_id IN (SELECT value FROM json_each(?))
       AND estado NOT IN ('cerrada', 'cancelada'))`,
    JSON.stringify(toca.map((p) => p.id)),
  );
  if (stmts.length) await db.batch([sinOrden, ...stmts]);
  return toca.length;
}

export interface PuntoParaGenerar extends PuntoCondicion {
  id: number;
  activo_id: number;
  organizacion_id: number;
  nombre: string;
  unidad: string;
  especialidad: string;
  instrucciones: string;
}

/**
 * Las medidas que cuentan para un punto: las que hay desde que terminó su último mantenimiento (una orden de ese punto
 * terminada o cerrada), porque el mantenimiento devuelve el estado a su origen. Como mucho, las 20 últimas.
 */
export async function lecturasVigentes(db: D1Database, puntoId: number): Promise<Lectura[]> {
  return (await lecturasVigentesDe(db, [puntoId])).get(puntoId) ?? [];
}

/**
 * Lo mismo para varios puntos, en una sola consulta: D1 limita las consultas de cada petición (50 en el
 * plan gratuito), así que con una por punto un taller con muchos puntos podría quedarse sin ver la lista.
 */
export async function lecturasVigentesDe(db: D1Database, puntos: readonly number[]): Promise<Map<number, Lectura[]>> {
  if (!puntos.length) return new Map();
  const { results } = await db
    .prepare(
      `SELECT p.id, (SELECT json_group_array(json_array(x.fecha, x.valor)) FROM (
           SELECT l.fecha, l.valor FROM lecturas l WHERE l.punto_id = p.id AND l.fecha >= COALESCE((
             SELECT substr(MAX(o.fin), 1, 10) FROM ordenes o
             WHERE o.punto_id = p.id AND o.estado IN ('terminada', 'cerrada')
           ), '0000-00-00') ORDER BY l.fecha DESC, l.id DESC LIMIT 20) x) AS lecturas
       FROM puntos_medida p WHERE p.id IN (SELECT value FROM json_each(?))`,
    )
    .bind(JSON.stringify(puntos))
    .all<{ id: number; lecturas: string }>();
  return new Map(
    results.map((r) => [
      r.id,
      (JSON.parse(r.lecturas) as [string, number][]).map(([fecha, valor]) => ({ fecha, valor })).reverse(),
    ]),
  );
}

const COLUMNAS_PUNTO = `p.id, p.activo_id, a.organizacion_id, p.nombre, p.sentido, p.valor_alerta, p.valor_alarma, p.frecuencia_dias,
  p.alerta_contraria, p.alarma_contraria, p.muestras, p.antelacion_dias, p.especialidad, p.instrucciones, m.unidad`;

/**
 * Crea una orden preventiva condicional o predictiva por cada punto de medida activo que la necesita y que no tiene
 * otra orden abierta. `soloPunto` limita a un punto (al apuntar una medida). Devuelve cuántas ha creado.
 */
export async function generarCondicionales(
  db: D1Database,
  hoy: string,
  soloPunto?: number,
  org?: number,
): Promise<number> {
  const { results } = await db
    .prepare(
      `SELECT ${COLUMNAS_PUNTO} FROM puntos_medida p JOIN magnitudes m ON m.codigo = p.magnitud
       JOIN activos a ON a.id = p.activo_id
       WHERE p.activo = 1 AND a.estado != 'baja' AND ${EN_USO} AND (? IS NULL OR p.id = ?)
         AND (? IS NULL OR a.organizacion_id = ?) AND NOT EXISTS (
         SELECT 1 FROM ordenes o WHERE o.punto_id = p.id AND o.estado NOT IN ('terminada', 'cerrada', 'cancelada'))
         AND NOT EXISTS (SELECT 1 FROM ordenes o JOIN orden_propuestas x ON x.orden_id = o.id
           WHERE o.punto_id = p.id AND x.resultado = 'rechazada' AND x.hasta > ?)`,
    )
    .bind(soloPunto ?? null, soloPunto ?? null, org ?? null, org ?? null, hoy)
    .all<PuntoParaGenerar>();
  const lecturas = await lecturasVigentesDe(
    db,
    results.map((p) => p.id),
  );
  let creadas = 0;
  let reparto: Awaited<ReturnType<typeof repartoDe>> | undefined;
  for (const p of results) {
    const e = estadoPunto(p, lecturas.get(p.id) ?? [], hoy);
    const modalidad = ordenNecesaria(p, e, hoy);
    if (!modalidad) continue;
    reparto ??= await repartoDe(db, hoy);
    const por = reparto(p.organizacion_id, null);
    const medida = `${e.ultimo_valor} ${p.unidad} el ${e.ultima_fecha} (alarma: ${p.valor_alarma}${typeof p.alarma_contraria === 'number' ? ` y ${p.alarma_contraria}` : ''} ${p.unidad})`;
    const titulo =
      modalidad === 'condicional'
        ? `${p.nombre}: medida en alarma`
        : `${p.nombre}: llegará a la alarma hacia el ${e.fecha_alarma_prevista}`;
    const descripcion = [
      modalidad === 'condicional'
        ? `Última medida ${medida}.`
        : `Última medida ${medida}. La tendencia (${e.pendiente_dia} ${p.unidad} al día) llega a la alarma hacia el ${e.fecha_alarma_prevista}.`,
      p.instrucciones,
    ]
      .filter(Boolean)
      .join('\n\n');
    const crear = sentenciasCrearOrden(db, {
      activo_id: p.activo_id,
      punto_id: p.id,
      tipo: 'preventiva',
      prioridad: modalidad === 'condicional' ? 2 : 3,
      estado: por ? 'aviso' : 'pendiente',
      titulo,
      descripcion,
      especialidad: p.especialidad,
      modalidad,
      comentario:
        modalidad === 'condicional' ? 'Generada por una medida en alarma' : 'Generada por la previsión de la tendencia',
    });
    const [, fila] = await db.batch<{ id: number }>([
      exigir(
        db,
        `NOT EXISTS (SELECT 1 FROM ordenes WHERE punto_id = ? AND estado NOT IN ('terminada', 'cerrada', 'cancelada'))`,
        p.id,
      ),
      ...crear,
      ...(por ? [sentenciaProponer(db, por)] : []),
    ]);
    const id = fila!.results[0]!.id;
    await notificar(db, {
      para: 'ordenes.planificar',
      organizacion: p.organizacion_id,
      tipo: 'alarma',
      texto: por ? `Por aceptar. ${titulo}` : titulo,
      enlace: `/ordenes/${id}`,
    });
    creadas++;
  }
  return creadas;
}
