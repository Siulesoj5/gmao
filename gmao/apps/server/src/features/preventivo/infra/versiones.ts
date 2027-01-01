import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { oneOf, optionalText } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { CAMPOS_PLANTILLA } from '../../modelos/domain/plantillas.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { ajustesDe } from '../../organizaciones/infra/ajustes.ts';

/**
 * Versiones de un plan: lo que dice (qué se hace, cada cuánto, por qué) no se cambia encima. Cada cambio es una versión
 * que se pide, se aprueba si la organización lo tiene así, y empieza a valer ese día o el que se diga. Cuándo se hizo por
 * última vez, el proveedor y si está parado no son parte de la versión.
 */
export const CAMPOS_VERSION = [...CAMPOS_PLANTILLA, 'tipo_inspeccion', 'emision'] as const;

const EN_JSON = `json_object(${CAMPOS_VERSION.map((k) => `'${k}', p.${k}`).join(', ')})`;
const ABIERTA = "estado IN ('pendiente', 'aprobada')";
const HOY = "date('now')";

/** ¿Los cambios de los planes los tiene que aprobar otra persona? */
export const conAprobacion = async (db: D1Database, org: number): Promise<boolean> =>
  (await ajustesDe(db, org)).aprobar_planes === '1';

export interface CambioDePlan {
  plan_id: number;
  datos: Record<string, unknown>;
  cambios: string;
  motivo?: string;
  desde?: string | null;
  poner_en_uso?: boolean;
  plantilla_id?: number | null;
  plantilla_revision?: number | null;
}

/** Nadie ha pedido otro cambio de esos planes mientras tanto. */
export const sinCambioAbierto = (db: D1Database, planes: readonly number[]) =>
  exigir(
    db,
    `NOT EXISTS (SELECT 1 FROM plan_versiones WHERE ${ABIERTA} AND plan_id IN (SELECT value FROM json_each(?)))`,
    JSON.stringify(planes),
  );

/** Apunta los cambios y, si no hace falta aprobarlos, los pone a valer los que ya tocan. */
export function sentenciasCambiar(
  db: D1Database,
  cambios: readonly CambioDePlan[],
  usuario: number,
  aprobar: boolean,
): D1PreparedStatement[] {
  if (!cambios.length) return [];
  const planes = cambios.map((x) => x.plan_id);
  const filas = cambios.map((x) => ({
    ...x,
    datos: Object.fromEntries(CAMPOS_VERSION.map((k) => [k, x.datos[k] ?? null])),
    motivo: x.motivo ?? '',
    poner_en_uso: x.poner_en_uso ? 1 : 0,
  }));
  return [
    sinCambioAbierto(db, planes),
    db
      .prepare(
        `INSERT INTO plan_versiones (plan_id, estado, datos, cambios, motivo, desde, poner_en_uso, plantilla_id,
           plantilla_revision, pedida_por)
         SELECT j.value ->> 'plan_id', ?, j.value -> 'datos', j.value ->> 'cambios', j.value ->> 'motivo',
           j.value ->> 'desde', j.value ->> 'poner_en_uso', j.value ->> 'plantilla_id',
           j.value ->> 'plantilla_revision', ? FROM json_each(?) j`,
      )
      .bind(aprobar ? 'pendiente' : 'aprobada', usuario, JSON.stringify(filas)),
    ...(aprobar ? [] : sentenciasVigentes(db, planes)),
  ];
}

/** Lo mismo para planes recién creados, que esperan parados y con la versión 0 a que se aprueben. */
export const sentenciaProponerNuevos = (db: D1Database, planes: string, usuario: number, ...valores: string[]) =>
  db
    .prepare(
      `INSERT INTO plan_versiones (plan_id, estado, datos, cambios, poner_en_uso, plantilla_id, plantilla_revision,
         pedida_por)
       SELECT p.id, 'pendiente', ${EN_JSON}, 'Plan nuevo', 1, p.plantilla_id, p.plantilla_revision, ?
       FROM planes p WHERE p.version = 0 AND p.id IN (${planes})
         AND NOT EXISTS (SELECT 1 FROM plan_versiones v WHERE v.plan_id = p.id)`,
    )
    .bind(usuario, ...valores);

/** Pone a valer las versiones aprobadas que ya tocan: las de esos planes o, sin ellos, todas. */
function sentenciasVigentes(db: D1Database, planes: readonly number[] | null): D1PreparedStatement[] {
  const TOCA = `v.estado = 'aprobada' AND (v.desde IS NULL OR v.desde <= ${HOY})
    AND (?1 IS NULL OR v.plan_id IN (SELECT value FROM json_each(?1)))`;
  const cuales = planes && JSON.stringify(planes);
  const poner = (sql: string) => db.prepare(sql).bind(cuales);
  return [
    // De un plan que nunca se había cambiado, primero se guarda cómo era.
    poner(
      `INSERT INTO plan_versiones (plan_id, version, estado, datos, creado, vigente)
       SELECT p.id, p.version, 'sustituida', ${EN_JSON}, p.creado, p.creado FROM planes p
       WHERE p.version > 0 AND EXISTS (SELECT 1 FROM plan_versiones v WHERE v.plan_id = p.id AND ${TOCA})
         AND NOT EXISTS (SELECT 1 FROM plan_versiones x WHERE x.plan_id = p.id AND x.version IS NOT NULL)`,
    ),
    poner(
      `UPDATE plan_versiones SET estado = 'sustituida' WHERE estado = 'vigente'
         AND plan_id IN (SELECT v.plan_id FROM plan_versiones v WHERE ${TOCA})`,
    ),
    poner(
      `UPDATE planes SET ${CAMPOS_VERSION.map((k) => `${k} = json_extract(v.datos, '$.${k}')`).join(', ')},
         dia_mes = COALESCE(planes.dia_mes, CAST(strftime('%d', planes.ultima_fecha) AS INTEGER)),
         plantilla_id = COALESCE(v.plantilla_id, planes.plantilla_id),
         plantilla_revision = COALESCE(v.plantilla_revision, planes.plantilla_revision),
         activo = CASE WHEN v.poner_en_uso = 1 AND NOT EXISTS (SELECT 1 FROM activos a WHERE a.id = planes.activo_id
           AND a.estado = 'baja') THEN 1 ELSE planes.activo END,
         version = planes.version + 1
       FROM plan_versiones v WHERE v.plan_id = planes.id AND ${TOCA}`,
    ),
    poner(
      `INSERT INTO plan_cambios (plan_id, que, detalle, motivo, usuario_id)
       SELECT v.plan_id, CASE WHEN v.poner_en_uso = 1 THEN 'en_uso' ELSE 'cambiado' END, v.cambios, v.motivo,
         v.pedida_por FROM plan_versiones v WHERE ${TOCA}`,
    ),
    // La última, porque las demás la buscan como aprobada.
    poner(
      `UPDATE plan_versiones AS v SET estado = 'vigente', vigente = datetime('now'),
         version = (SELECT p.version FROM planes p WHERE p.id = v.plan_id) WHERE ${TOCA}`,
    ),
  ];
}

/** Las versiones aprobadas para otro día empiezan a valer al llegar. Se llama antes de crear las órdenes que tocan. */
export async function ponerVigentes(db: D1Database): Promise<void> {
  const hay = await db
    .prepare(`SELECT 1 FROM plan_versiones WHERE estado = 'aprobada' AND (desde IS NULL OR desde <= ${HOY}) LIMIT 1`)
    .first();
  if (hay) await db.batch(sentenciasVigentes(db, null));
}

/** Avisa a quien puede aprobarlo, menos a quien lo pide. */
export const avisarPropuesta = (db: D1Database, org: number, usuario: number, texto: string, enlace: string) =>
  sentenciasNotificar(db, {
    ...{ para: 'preventivo.gestionar', organizacion: org, tipo: 'plan', salvo: usuario },
    ...{ texto: texto.slice(0, 300), enlace },
  });

/** Aprobar, rechazar o retirar el cambio que espera un plan. */
export async function decidirVersion(c: Context<AppEnv>, plan: { id: number; titulo: string }) {
  requirePermiso(c, 'preventivo.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postPlanesByIdVersion'>(c);
  const accion = oneOf(b.accion, ['aprobar', 'rechazar', 'retirar'] as const, 'Qué se hace');
  const comentario = optionalText(b.comentario, 300);
  const v =
    (await db
      .prepare(`SELECT id, estado, desde, pedida_por FROM plan_versiones WHERE plan_id = ? AND ${ABIERTA}`)
      .bind(plan.id)
      .first<{ id: number; estado: string; desde: string | null; pedida_por: number | null }>()) ??
    fail(409, 'Este plan no tiene ningún cambio esperando');
  if (v.id !== b.id) fail(409, 'El cambio que esperaba es otro: ábrelo otra vez');
  if (accion === 'retirar') {
    if (v.estado === 'pendiente' && v.pedida_por !== u.id) fail(403, 'Lo retira quien lo pidió. Tú puedes rechazarlo');
  } else {
    if (v.estado !== 'pendiente') fail(409, 'Ya está aprobado');
    if (v.pedida_por === u.id && (await conAprobacion(db, orgDe(u))))
      fail(403, 'Lo tiene que decidir otra persona, no quien lo pide');
    if (accion === 'rechazar' && !comentario) fail(400, 'Di por qué no');
  }
  const estado = { aprobar: 'aprobada', rechazar: 'rechazada', retirar: 'retirada' }[accion];
  const enlace = `/preventivo/planes/${plan.id}`;
  await db.batch([
    exigir(db, '(SELECT estado FROM plan_versiones WHERE id = ?) = ?', v.id, v.estado),
    db
      .prepare(
        `UPDATE plan_versiones SET estado = ?, comentario = ?, decidida_por = ?, decidida = datetime('now') WHERE id = ?`,
      )
      .bind(estado, comentario, u.id, v.id),
    ...(accion === 'aprobar' ? sentenciasVigentes(db, [plan.id]) : []),
    auditar(c, {
      accion: `planes.${accion}`,
      modulo: 'preventivo',
      objeto: `plan:${plan.id}`,
      detalle: plan.titulo,
      motivo: comentario,
    }),
    ...(accion === 'retirar' || v.pedida_por === null
      ? []
      : sentenciasNotificar(db, {
          ...{ para: [v.pedida_por], tipo: 'plan', salvo: u.id, enlace },
          texto: `${accion === 'aprobar' ? 'Aprobado' : 'No aprobado'} tu cambio en el plan «${plan.titulo}»`,
        })),
  ]);
  return reply<'postPlanesByIdVersion'>(c, { ok: true });
}
