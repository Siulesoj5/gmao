import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { optionalDate, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { lectorDeAjustes } from '../../organizaciones/infra/ajustes.ts';
import { type Emision, type PorQue, porQueEspera } from '../domain/emision.ts';
import { sumarDias } from '../domain/vencimiento.ts';

export type { Emision } from '../domain/emision.ts';

/**
 * Las órdenes del preventivo que alguien tiene que aceptar antes de que cuenten como trabajo. Son órdenes preventivas
 * en el estado «aviso»: se aprueban, se rechazan y se deshacen como un aviso, y mientras tanto no reservan hueco en el
 * plan semanal. Aceptarla no autoriza nada más: ni compras, ni gasto, ni empezar sin la seguridad que pida la máquina.
 */
export const ES_PROPUESTA = "o.tipo = 'preventiva' AND o.estado = 'aviso'";

/** Para cada orden que toca, si se manda sola (null) o por qué espera. Lleva la cuenta de las que se mandan hoy. */
export async function repartoDe(
  db: D1Database,
  hoy: string,
): Promise<(organizacion: number, plan: Emision | null) => PorQue | null> {
  const [ajustes, { results }] = await Promise.all([
    lectorDeAjustes(db),
    db
      .prepare(
        `SELECT a.organizacion_id AS org, COUNT(*) AS n FROM ordenes o JOIN activos a ON a.id = o.activo_id
         WHERE o.creada >= ? AND (o.plan_id IS NOT NULL OR o.punto_id IS NOT NULL)
           AND o.id NOT IN (SELECT orden_id FROM orden_propuestas) GROUP BY a.organizacion_id`,
      )
      .bind(hoy)
      .all<{ org: number; n: number }>(),
  ]);
  const hechas = new Map(results.map((r) => [r.org, r.n]));
  const reglas = new Map<number, { sola: boolean; tope: number }>();
  return (organizacion, plan) => {
    const puestos = reglas.get(organizacion) ?? leer(ajustes(organizacion));
    reglas.set(organizacion, puestos);
    const n = hechas.get(organizacion) ?? 0;
    const por = porQueEspera({ plan, ...puestos, hechas: n });
    if (!por) hechas.set(organizacion, n + 1);
    return por;
  };
}
const leer = (a: { preventivo_solo: string; preventivo_tope: string }) => ({
  sola: a.preventivo_solo === '1',
  tope: Number(a.preventivo_tope) || 0,
});

/** Apunta que la orden que se acaba de crear es una propuesta. Va detrás de `sentenciasCrearOrden`, en el mismo lote. */
export const sentenciaProponer = (db: D1Database, por: PorQue) =>
  db.prepare('INSERT INTO orden_propuestas (orden_id, por) VALUES ((SELECT MAX(id) FROM ordenes), ?)').bind(por);

export const sentenciaAceptar = (db: D1Database, usuario: number, ordenes: readonly number[]) =>
  db
    .prepare(
      `UPDATE orden_propuestas SET resultado = 'aceptada', decidida = datetime('now'), decidida_por = ?
       WHERE orden_id IN (SELECT value FROM json_each(?))`,
    )
    .bind(usuario, JSON.stringify(ordenes));

/**
 * Decir que no a una propuesta: hace falta hasta cuándo, para que no vuelva a salir a la hora siguiente. El plan queda
 * aplazado a ese día y sigue contando como vencido si ya tocaba: no se da por hecho.
 */
export function sentenciasNoAceptar(
  db: D1Database,
  orden: { id: number; plan_id: number | null },
  b: { hasta?: unknown; comentario?: unknown },
  usuario: number,
): D1PreparedStatement[] {
  const hoy = new Date().toISOString().slice(0, 10);
  const hasta = optionalDate(b.hasta, 'Hasta cuándo') ?? fail(400, 'Di cuándo se vuelve a proponer');
  const motivo = text(b.comentario, 'por qué no se hace ahora', 1000);
  if (hasta <= hoy) fail(400, 'Elige un día que no haya pasado');
  if (hasta > sumarDias(hoy, 366)) fail(400, 'Como mucho, dentro de un año. Si no hace falta, para el plan');
  return [
    db
      .prepare(
        `UPDATE orden_propuestas SET resultado = 'rechazada', hasta = ?, decidida = datetime('now'), decidida_por = ?,
           aplazado_antes = (SELECT aplazado_a FROM planes WHERE id = ?) WHERE orden_id = ?`,
      )
      .bind(hasta, usuario, orden.plan_id, orden.id),
    ...(orden.plan_id === null
      ? []
      : [
          db.prepare('UPDATE planes SET aplazado_a = ? WHERE id = ?').bind(hasta, orden.plan_id),
          db
            .prepare(
              "INSERT INTO plan_cambios (plan_id, que, detalle, motivo, usuario_id) VALUES (?, 'aplazado', ?, ?, ?)",
            )
            .bind(
              orden.plan_id,
              `No se acepta la orden ${orden.id}: se vuelve a proponer el ${hasta.split('-').reverse().join('/')}`,
              motivo.slice(0, 300),
              usuario,
            ),
        ]),
  ];
}

/** Al deshacer la decisión, la propuesta vuelve a esperar y el plan, al día que tenía. */
export const sentenciasVolverAProponer = (db: D1Database, orden: { id: number; plan_id: number | null }) => [
  db
    .prepare(
      `UPDATE planes SET aplazado_a = (SELECT x.aplazado_antes FROM orden_propuestas x WHERE x.orden_id = ?1)
       WHERE id = ?2 AND EXISTS (SELECT 1 FROM orden_propuestas x WHERE x.orden_id = ?1 AND x.resultado = 'rechazada')`,
    )
    .bind(orden.id, orden.plan_id),
  db
    .prepare(
      `UPDATE orden_propuestas SET resultado = '', hasta = NULL, aplazado_antes = NULL, decidida = NULL,
         decidida_por = NULL WHERE orden_id = ?`,
    )
    .bind(orden.id),
];

/** Lo que espera a que alguien lo acepte, lo que antes tocaba primero. */
export async function propuestas(c: Context<AppEnv>) {
  const { results } = await c.env.DB.prepare(
    `SELECT o.id, o.titulo, o.activo_id, a.codigo AS activo_codigo, a.nombre AS activo_nombre, o.prioridad,
       o.plan_toca AS toca, o.plan_limite AS limite, o.horas_estimadas AS horas, x.por, o.plan_id, o.punto_id
     FROM ordenes o JOIN activos a ON a.id = o.activo_id JOIN orden_propuestas x ON x.orden_id = o.id
     WHERE ${ES_PROPUESTA} AND ${filtroActivos(c.get('user'))} ORDER BY o.prioridad, o.plan_toca, o.id`,
  ).all<OpResponse<'getPlanesPropuestas'>[number]>();
  return reply<'getPlanesPropuestas'>(c, results);
}

/** Aceptar varias a la vez: pasan a «pendiente», como las que se mandan solas. */
export async function aceptarPropuestas(c: Context<AppEnv>) {
  requirePermiso(c, 'ordenes.planificar');
  const u = c.get('user');
  const db = c.env.DB;
  const b = await readOpBody<'postPlanesPropuestas'>(c);
  const ids = [...new Set(Array.isArray(b.ordenes) ? b.ordenes.map(Number) : [])];
  if (!ids.length || ids.some((n) => !Number.isInteger(n))) fail(400, 'Elige qué se acepta');
  const lista = JSON.stringify(ids);
  const { results } = await db
    .prepare(
      `SELECT o.id FROM ordenes o JOIN activos a ON a.id = o.activo_id
       WHERE o.id IN (SELECT value FROM json_each(?)) AND ${ES_PROPUESTA} AND a.organizacion_id = ?
         AND ${filtroActivos(u)}`,
    )
    .bind(lista, orgDe(u))
    .all<{ id: number }>();
  if (results.length !== ids.length) fail(409, 'Alguna ya se ha decidido: vuelve a cargar la página');
  await db.batch([
    exigir(
      db,
      `(SELECT COUNT(*) FROM ordenes o WHERE o.id IN (SELECT value FROM json_each(?)) AND ${ES_PROPUESTA}) = ?`,
      lista,
      ids.length,
    ),
    db.prepare("UPDATE ordenes SET estado = 'pendiente' WHERE id IN (SELECT value FROM json_each(?))").bind(lista),
    db
      .prepare(
        `INSERT INTO ordenes_historial (orden_id, usuario_id, de, a, comentario)
         SELECT value, ?, 'aviso', 'pendiente', '' FROM json_each(?)`,
      )
      .bind(u.id, lista),
    sentenciaAceptar(db, u.id, ids),
    auditar(c, {
      accion: 'planes.aceptar',
      modulo: 'preventivo',
      objeto: `orden:${ids[0]}`,
      detalle: `Órdenes ${ids.join(', ')}`.slice(0, 300),
    }),
  ]);
  return reply<'postPlanesPropuestas'>(c, { aceptadas: ids.length });
}
