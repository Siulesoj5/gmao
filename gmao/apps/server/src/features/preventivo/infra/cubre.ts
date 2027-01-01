import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { oneOf, optionalId, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import {
  COLUMNAS_VENCIMIENTO,
  cuentaDesde,
  perdidas,
  type PlanVencimiento,
  proxima,
  sumarDias,
} from '../domain/vencimiento.ts';
import { contarDesdeAhora } from './contador.ts';
import { avisarPropuesta, conAprobacion } from './versiones.ts';

/** Revisiones que ya incluyen otras más pequeñas de la misma máquina (ADR 0141). Se monta en /api/planes. */
export const cubre = new Hono<AppEnv>();

type Ficha = OpResponse<'getPlanesById'>;

/** La relación `k` vale: está aprobada y ninguno de los dos planes ha cambiado desde entonces. */
const VALE = `k.aprobada IS NOT NULL
  AND k.version = (SELECT version FROM planes WHERE id = k.plan_id)
  AND k.cubierto_version = (SELECT version FROM planes WHERE id = k.cubierto_id)`;

/** Lo que enseña la ficha de un plan: a cuáles incluye, cuáles lo incluyen y las veces que se hizo con otro. */
export async function cubreDe(
  db: D1Database,
  plan: number,
): Promise<Pick<Ficha, 'cubre' | 'cubierto_por' | 'cumplidos'>> {
  const lado = (suyo: 'plan_id' | 'cubierto_id', otro: 'plan_id' | 'cubierto_id') =>
    db
      .prepare(
        `SELECT k.id, k.${otro} AS plan_id, p.titulo, k.motivo, k.pedida_por, q.nombre AS pedida, x.nombre AS aprobada_por,
           k.aprobada, CASE WHEN ${VALE} THEN 'vale' WHEN k.aprobada IS NULL THEN 'por_aprobar' ELSE 'cambiado' END AS estado
         FROM plan_cubre k JOIN planes p ON p.id = k.${otro} LEFT JOIN usuarios q ON q.id = k.pedida_por
         LEFT JOIN usuarios x ON x.id = k.aprobada_por WHERE k.${suyo} = ? ORDER BY p.titulo`,
      )
      .bind(plan)
      .all<Ficha['cubre'][number]>();
  const [suyas, otras, cumplidos] = await Promise.all([
    lado('plan_id', 'cubierto_id'),
    lado('cubierto_id', 'plan_id'),
    db
      .prepare(
        `SELECT x.orden_id, x.fecha, o.titulo FROM plan_cumplidos x JOIN ordenes o ON o.id = x.orden_id
         WHERE x.plan_id = ? ORDER BY x.fecha DESC LIMIT 20`,
      )
      .bind(plan)
      .all<Ficha['cumplidos'][number]>(),
  ]);
  return { cubre: suyas.results, cubierto_por: otras.results, cumplidos: cumplidos.results };
}

interface PlanCorto {
  id: number;
  titulo: string;
  activo_id: number;
  tipo_inspeccion: string | null;
  version: number;
}
async function planDe(db: D1Database, u: SessionUser, id: number): Promise<PlanCorto> {
  const p = await db
    .prepare(
      `SELECT p.id, p.titulo, p.activo_id, p.tipo_inspeccion, p.version FROM planes p JOIN activos a ON a.id = p.activo_id
       WHERE p.id = ? AND ${filtroActivos(u)}`,
    )
    .bind(id)
    .first<PlanCorto>();
  return p ?? fail(404, 'Ese plan no existe');
}

cubre.post('/:id/cubre', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const p = await planDe(db, u, param(c));
  const b = await readOpBody<'postPlanesByIdCubre'>(c);
  const otro = await planDe(db, u, optionalId(b.plan_id, 'Plan') ?? fail(400, 'Elige el plan que ya va incluido'));
  const motivo = text(b.motivo, 'por qué va incluido', 500);
  if (otro.id === p.id) fail(400, 'Es el mismo plan');
  if (otro.activo_id !== p.activo_id) fail(400, 'Ese plan es de otra máquina');
  if (otro.tipo_inspeccion) fail(409, 'Una inspección obligatoria se hace siempre aparte');
  if (!p.version || !otro.version) fail(409, 'Uno de los dos planes está sin aprobar');
  const ya = await db
    .prepare(
      'SELECT 1 FROM plan_cubre WHERE (plan_id = ?1 AND cubierto_id = ?2) OR (plan_id = ?2 AND cubierto_id = ?1)',
    )
    .bind(p.id, otro.id)
    .first();
  if (ya) fail(409, 'Uno de los dos ya incluye al otro');
  const espera = await conAprobacion(db, orgDe(u));
  await db.batch([
    db
      .prepare(
        `INSERT INTO plan_cubre (plan_id, cubierto_id, motivo, version, cubierto_version, pedida_por, aprobada_por, aprobada)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, CASE WHEN ?7 THEN NULL ELSE ?6 END, CASE WHEN ?7 THEN NULL ELSE datetime('now') END)`,
      )
      .bind(p.id, otro.id, motivo, p.version, otro.version, u.id, espera ? 1 : 0),
    auditar(c, {
      ...{ accion: 'planes.cubre', modulo: 'preventivo', objeto: `plan:${p.id}`, motivo },
      detalle: `«${p.titulo}» ya incluye «${otro.titulo}»`,
    }),
    ...(espera
      ? avisarPropuesta(
          ...([db, orgDe(u), u.id, `Por aprobar: «${p.titulo}» ya incluye «${otro.titulo}»`] as const),
          `/preventivo/planes/${p.id}`,
        )
      : []),
  ]);
  return reply<'postPlanesByIdCubre'>(c, { por_aprobar: espera }, 201);
});

/** Aprobarlo, repasarlo cuando un plan ha cambiado o quitarlo. */
cubre.post('/:id/cubre/:cual', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const p = await planDe(db, u, param(c));
  const k =
    (await db
      .prepare(
        `SELECT k.id, k.pedida_por, k.aprobada, o.titulo FROM plan_cubre k JOIN planes o ON o.id = k.cubierto_id
         WHERE k.id = ? AND k.plan_id = ?`,
      )
      .bind(param(c, 'cual'), p.id)
      .first<{ id: number; pedida_por: number | null; aprobada: string | null; titulo: string }>()) ??
    fail(404, 'Eso ya no está');
  const b = await readOpBody<'postPlanesByIdCubreByCual'>(c);
  const accion = oneOf(b.accion, ['aprobar', 'repasar', 'quitar'] as const, 'Qué se hace');
  const espera = await conAprobacion(db, orgDe(u));
  if (accion === 'aprobar' && k.aprobada) fail(409, 'Ya está aprobado');
  if (accion === 'aprobar' && espera && k.pedida_por === u.id) fail(403, 'Lo tiene que aprobar otra persona');
  const ahora =
    'version = (SELECT version FROM planes WHERE id = plan_id), cubierto_version = (SELECT version FROM planes WHERE id = cubierto_id)';
  const hacer = {
    quitar: () => db.prepare('DELETE FROM plan_cubre WHERE id = ?').bind(k.id),
    aprobar: () =>
      db.prepare(`UPDATE plan_cubre SET aprobada = datetime('now'), aprobada_por = ? WHERE id = ?`).bind(u.id, k.id),
    repasar: () =>
      db
        .prepare(
          `UPDATE plan_cubre SET ${ahora}, pedida_por = ?1, pedida = datetime('now'),
             aprobada = CASE WHEN ?2 THEN NULL ELSE datetime('now') END, aprobada_por = CASE WHEN ?2 THEN NULL ELSE ?1 END
           WHERE id = ?3`,
        )
        .bind(u.id, espera ? 1 : 0, k.id),
  }[accion];
  await db.batch([
    exigir(db, 'EXISTS (SELECT 1 FROM plan_cubre WHERE id = ?)', k.id),
    hacer(),
    auditar(c, {
      ...{ accion: 'planes.cubre', modulo: 'preventivo', objeto: `plan:${p.id}` },
      detalle: `${{ aprobar: 'Aprobado', repasar: 'Repasado', quitar: 'Quitado' }[accion]}: «${p.titulo}» ya incluye «${k.titulo}»`,
    }),
    ...(accion === 'repasar' && espera
      ? avisarPropuesta(
          ...([db, orgDe(u), u.id, `Por aprobar: «${p.titulo}» ya incluye «${k.titulo}»`] as const),
          `/preventivo/planes/${p.id}`,
        )
      : []),
  ]);
  return reply<'postPlanesByIdCubreByCual'>(c, { ok: true });
});

interface Toca extends PlanVencimiento {
  id: number;
}
/**
 * De los planes que tocan, los que esperan porque la revisión que los incluye ya tiene orden o toca a la vez. Esperan
 * solo los días de margen que tengan: si la grande se retrasa más, se hace la pequeña.
 */
export async function esperanAOtra(db: D1Database, toca: readonly Toca[], hoy: string): Promise<Set<number>> {
  if (!toca.length) return new Set();
  const { results } = await db
    .prepare(
      `SELECT k.plan_id, k.cubierto_id, (SELECT MIN(substr(o.creada, 1, 10)) FROM ordenes o WHERE o.plan_id = k.plan_id
         AND o.estado IN ('pendiente', 'asignada', 'en_curso', 'en_espera', 'terminada')) AS desde
       FROM plan_cubre k WHERE k.cubierto_id IN (SELECT value FROM json_each(?)) AND ${VALE}`,
    )
    .bind(JSON.stringify(toca.map((p) => p.id)))
    .all<{ plan_id: number; cubierto_id: number; desde: string | null }>();
  const juntos = new Map(toca.map((p) => [p.id, p]));
  const esperan = new Set<number>();
  for (const k of results) {
    const p = juntos.get(k.cubierto_id)!;
    const desde = k.desde ?? (juntos.has(k.plan_id) ? hoy : null);
    if (desde === null) continue;
    // Si toca por horas de uso no hay un día en que tocara: el margen cuenta desde que la grande tiene orden.
    const { fecha } = proxima(p);
    const porFecha = fecha !== null && hoy >= sumarDias(fecha, -(p.antelacion_dias ?? 0));
    const hasta = sumarDias(porFecha ? fecha : desde, p.margen_dias ?? 0);
    if (hoy <= hasta) esperan.add(p.id);
  }
  return esperan;
}

/**
 * Al cerrar la orden de un plan: lo que se pasó de fecha y vale por esta vez, y los planes que esta revisión ya incluye,
 * que cuentan como hechos. Las órdenes de estos que nadie había empezado se cancelan.
 */
export async function sentenciasCubiertos(
  db: D1Database,
  u: SessionUser,
  orden: { id: number; plan_id: number; activo_id: number },
  plan: PlanVencimiento,
  hecha: string,
): Promise<D1PreparedStatement[]> {
  const dias = perdidas(plan, hecha).map((d) => d.split('-').reverse().join('/'));
  const stmts: D1PreparedStatement[] = dias.length
    ? [
        db
          .prepare("INSERT INTO plan_cambios (plan_id, que, detalle, usuario_id) VALUES (?, 'saltado', ?, ?)")
          .bind(
            orden.plan_id,
            `La orden ${orden.id} se hizo tarde y vale también por ${dias.length === 1 ? 'la vez' : `las ${dias.length} veces`} de ${dias.slice(-6).join(', ')}`,
            u.id,
          ),
      ]
    : [];
  const { results } = await db
    .prepare(
      `SELECT p.id, p.titulo, ${COLUMNAS_VENCIMIENTO} FROM plan_cubre k JOIN planes p ON p.id = k.cubierto_id
       WHERE k.plan_id = ? AND p.activo = 1 AND p.ultima_fecha < ? AND ${VALE}`,
    )
    .bind(orden.plan_id, hecha)
    .all<PlanVencimiento & { id: number; titulo: string }>();
  if (!results.length) return stmts;
  const filas = JSON.stringify(results.map((p) => ({ id: p.id, desde: cuentaDesde(p, hecha) })));
  const SUS_ORDENES = `plan_id IN (SELECT value ->> 'id' FROM json_each(?)) AND estado IN ('aviso', 'pendiente', 'asignada')`;
  const { results: abiertas } = await db
    .prepare(`SELECT id, estado, asignado_id, titulo FROM ordenes WHERE ${SUS_ORDENES}`)
    .bind(filas)
    .all<{ id: number; estado: string; asignado_id: number | null; titulo: string }>();
  stmts.push(
    db
      .prepare(
        `UPDATE planes SET ultima_fecha = j.value ->> 'desde', aplazado_a = NULL,
           ultimas_horas = (SELECT horas_uso FROM activos WHERE id = ?) FROM json_each(?) j WHERE planes.id = j.value ->> 'id'`,
      )
      .bind(orden.activo_id, filas),
    contarDesdeAhora(
      db,
      results.map((p) => p.id),
    ),
    db
      .prepare(
        `INSERT OR IGNORE INTO plan_cumplidos (plan_id, orden_id, fecha) SELECT value ->> 'id', ?, ? FROM json_each(?)`,
      )
      .bind(orden.id, hecha, filas),
    db
      .prepare(
        `INSERT INTO ordenes_historial (orden_id, usuario_id, de, a, comentario)
         SELECT id, ?, estado, 'cancelada', ? FROM ordenes WHERE ${SUS_ORDENES}`,
      )
      .bind(u.id, `Ya está hecho con la orden ${orden.id}`, filas),
    db.prepare(`UPDATE ordenes SET estado = 'cancelada', espera_respuesta = NULL WHERE ${SUS_ORDENES}`).bind(filas),
    ...abiertas
      .filter((o) => o.asignado_id !== null)
      .flatMap((o) =>
        sentenciasNotificar(db, {
          ...{ para: [o.asignado_id!], tipo: 'asignada', enlace: `/ordenes/${o.id}`, salvo: u.id },
          texto: `La orden ${o.id} (${o.titulo}) ya no hace falta: está hecho con la ${orden.id}`.slice(0, 300),
        }),
      ),
  );
  return stmts;
}
