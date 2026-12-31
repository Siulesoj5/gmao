import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { flag, nowStamp, oneOf, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { comprobarPersona } from '../../mejora/infra/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { MOTIVOS_RECHAZO, sePuedeComprobar } from '../domain/respuesta.ts';
import { puedeVer } from './acceso.ts';
import { quienesAvisaron } from './conversacion.ts';
import { laboralesDe, sentenciasCrearOrden } from './crear.ts';
import { apunteHistorial, buscarOrden, type FilaOrden } from './d1-repo.ts';

/**
 * Qué se le contesta a quien avisa: por qué no sigue su aviso, a quién se pasa y si lo arreglado funciona (ADR 0088). Se
 * monta en /api/ordenes.
 */
export const respuesta = new Hono<AppEnv>();

type R = OpResponse<'getOrdenesByIdRespuesta'>;

/** Alguien dijo que sigue mal y no ha dicho otra cosa después. */
export const SIGUE_MAL = (orden: string): string =>
  `EXISTS (SELECT 1 FROM orden_comprobaciones x WHERE x.orden_id = ${orden} AND x.vale = 1 AND x.funciona = 0
     AND NOT EXISTS (SELECT 1 FROM orden_comprobaciones y WHERE y.orden_id = x.orden_id AND y.vale = 1
       AND y.usuario_id = x.usuario_id AND y.id > x.id))`;

async function buscar(c: Context<AppEnv>): Promise<FilaOrden> {
  const o = await buscarOrden(c.env.DB, param(c), c.get('user'));
  if (!(await puedeVer(c, o))) fail(404, 'Esa orden no existe');
  return o;
}

/** La avería que se arregla: la de la orden o, si el aviso repetía otro, la que siguió. */
async function laQueSigue(c: Context<AppEnv>, o: FilaOrden): Promise<FilaOrden> {
  const x = await c.env.DB.prepare('SELECT duplicada_de FROM ordenes WHERE id = ?')
    .bind(o.id)
    .first<{ duplicada_de: number | null }>();
  return x?.duplicada_de ? buscarOrden(c.env.DB, x.duplicada_de, c.get('user')) : o;
}

/** Dice si funciona quien avisó o quien planifica, nunca quien la ha arreglado. */
async function esQuienComprueba(c: Context<AppEnv>, o: FilaOrden): Promise<boolean> {
  const u = c.get('user');
  if (o.asignado_id === u.id) return false;
  return tiene(u, 'ordenes.planificar') || (await quienesAvisaron(c.env.DB, o)).some((x) => x.usuario === u.id);
}

/** Está arreglada hace poco y no hay ya otro aviso abierto que la continúe. */
async function tocaComprobar(c: Context<AppEnv>, o: FilaOrden): Promise<boolean> {
  if (!sePuedeComprobar(o, nowStamp())) return false;
  const otra = await c.env.DB.prepare(
    "SELECT 1 FROM ordenes WHERE sigue_a = ? AND estado NOT IN ('cerrada', 'cancelada', 'terminada')",
  )
    .bind(o.id)
    .first();
  return !otra;
}

respuesta.get('/:id/respuesta', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const o = await buscar(c);
  const sigue = await laQueSigue(c, o);
  const taller = tiene(u, 'ordenes.ver_todas') || tiene(u, 'ordenes.planificar');
  const [rechazo, dichas] = await Promise.all([
    db
      .prepare(
        `SELECT r.motivo, r.area, r.persona_id, p.nombre AS persona, r.recibido FROM orden_rechazos r
         LEFT JOIN usuarios p ON p.id = r.persona_id WHERE r.orden_id = ?`,
      )
      .bind(o.id)
      .first<NonNullable<R['rechazo']>>(),
    // Quien solo avisó ve lo que dijo, no lo de los demás.
    db
      .prepare(
        `SELECT x.id, x.usuario_id, p.nombre AS usuario, x.funciona, x.texto, x.vale, x.creado
         FROM orden_comprobaciones x LEFT JOIN usuarios p ON p.id = x.usuario_id
         WHERE x.orden_id = ? AND (? = 1 OR x.usuario_id = ?) ORDER BY x.id`,
      )
      .bind(sigue.id, taller ? 1 : 0, u.id)
      .all<Omit<R['comprobaciones'][number], 'funciona' | 'vale'> & { funciona: 0 | 1; vale: 0 | 1 }>(),
  ]);
  return reply<'getOrdenesByIdRespuesta'>(c, {
    rechazo,
    comprobaciones: dichas.results.map((x) => ({ ...x, funciona: x.funciona === 1, vale: x.vale === 1 })),
    puede_comprobar: (await tocaComprobar(c, sigue)) && (await esQuienComprueba(c, sigue)),
    puede_recibir: rechazo?.motivo === 'otra_area' && rechazo.persona_id === u.id && !rechazo.recibido,
    puede_recuperar: rechazo !== null && o.estado === 'cancelada' && tiene(u, 'ordenes.planificar'),
  });
});

/**
 * ¿Funciona? Si sigue mal y la orden está por validar, quien planifica lo ve y no puede cerrarla sin explicarlo. Si ya
 * estaba cerrada, se abre un aviso nuevo que continúa el anterior.
 */
respuesta.post('/:id/comprobacion', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const o = await laQueSigue(c, await buscar(c));
  if (!(await esQuienComprueba(c, o))) fail(403, 'Lo dice quien avisó, no quien la ha reparado');
  if (!(await tocaComprobar(c, o))) fail(409, 'De esta orden no se puede decir ahora si funciona');
  const b = await readOpBody<'postOrdenesByIdComprobacion'>(c);
  const funciona = flag(b.funciona, false);
  const dicho = funciona ? optionalText(b.texto, 1000) : text(b.texto, 'qué sigue pasando', 1000);
  const stmts = [
    exigir(db, '(SELECT estado FROM ordenes WHERE id = ?) = ?', o.id, o.estado),
    db
      .prepare('INSERT INTO orden_comprobaciones (orden_id, usuario_id, funciona, texto) VALUES (?, ?, ?, ?)')
      .bind(o.id, u.id, funciona, dicho),
  ];
  let nueva: number | null = null;
  if (!funciona && o.estado === 'cerrada') {
    const [r] = await db.batch<{ id: number }>([
      ...sentenciasCrearOrden(
        db,
        {
          ...{ activo_id: o.activo_id, tipo: 'correctiva', modalidad: o.modalidad, prioridad: o.prioridad },
          ...{ estado: 'aviso', solicitante_id: u.id, especialidad: o.especialidad },
          titulo: `Sigue mal: ${o.titulo}`.slice(0, 160),
          descripcion: dicho,
          comentario: `La orden ${o.id} no lo arregló`,
        },
        await laboralesDe(db, o),
      ),
      db.prepare('UPDATE ordenes SET sigue_a = ? WHERE id = (SELECT MAX(id) FROM ordenes)').bind(o.id),
      ...stmts,
    ]);
    nueva = r!.results[0]!.id;
  } else await db.batch(stmts);
  if (!funciona) {
    await db.batch(
      sentenciasNotificar(db, {
        ...{ para: 'ordenes.planificar', organizacion: orgDe(u), tipo: 'conversacion', salvo: u.id },
        texto: `Sigue mal lo que se arregló en ${o.activo_codigo}: ${dicho}`.slice(0, 300),
        enlace: `/ordenes/${nueva ?? o.id}`,
      }),
    );
  }
  return reply<'postOrdenesByIdComprobacion'>(c, { nueva }, 201);
});

/** La persona a la que se pasó el aviso dice que lo lleva. */
respuesta.post('/:id/recibir', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const o = await buscar(c);
  const r = await db
    .prepare('SELECT persona_id, recibido FROM orden_rechazos WHERE orden_id = ?')
    .bind(o.id)
    .first<{ persona_id: number | null; recibido: string | null }>();
  if (r?.persona_id !== u.id) fail(403, 'Este aviso no te lo han pasado a ti');
  if (r.recibido) fail(409, 'Este aviso ya lo habías recogido');
  await db.batch([
    db.prepare('UPDATE orden_rechazos SET recibido = ? WHERE orden_id = ? AND recibido IS NULL').bind(nowStamp(), o.id),
    ...(o.solicitante_id === null
      ? []
      : sentenciasNotificar(db, {
          ...{ para: [o.solicitante_id], tipo: 'conversacion', salvo: u.id, enlace: `/ordenes/${o.id}` },
          texto: `${u.nombre} se encarga de tu aviso ${o.id} (${o.activo_codigo})`,
        })),
  ]);
  return reply<'postOrdenesByIdRecibir'>(c, { ok: true });
});

/** Un aviso que se rechazó vuelve a estar sin aprobar, con su fecha de siempre. */
respuesta.post('/:id/recuperar', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const o = await buscar(c);
  const motivo = text((await readOpBody<'postOrdenesByIdRecuperar'>(c)).comentario, 'por qué se vuelve a mirar', 1000);
  const rechazado = await db.prepare('SELECT 1 FROM orden_rechazos WHERE orden_id = ?').bind(o.id).first();
  if (o.estado !== 'cancelada' || !rechazado) fail(409, 'Solo se vuelve a mirar un aviso rechazado');
  await db.batch([
    exigir(db, "(SELECT estado FROM ordenes WHERE id = ?) = 'cancelada'", o.id),
    db.prepare('DELETE FROM orden_rechazos WHERE orden_id = ?').bind(o.id),
    db.prepare("UPDATE ordenes SET estado = 'aviso' WHERE id = ?").bind(o.id),
    ...(o.maquina_parada
      ? [db.prepare("UPDATE activos SET estado = 'parada' WHERE id = ? AND estado = 'servicio'").bind(o.activo_id)]
      : []),
    apunteHistorial(db, o.id, u.id, 'cancelada', 'aviso', motivo),
    ...(o.solicitante_id === null
      ? []
      : sentenciasNotificar(db, {
          ...{ para: [o.solicitante_id], tipo: 'conversacion', salvo: u.id, enlace: `/ordenes/${o.id}` },
          texto: `Se vuelve a mirar tu aviso ${o.id} (${o.activo_codigo})`,
        })),
  ]);
  return reply<'postOrdenesByIdRecuperar'>(c, { ok: true });
});

/** Lo que se guarda al rechazar un aviso, además del comentario. */
export async function sentenciasRechazar(
  c: Context<AppEnv>,
  o: FilaOrden,
  b: { motivo_rechazo?: unknown; area?: unknown; persona_id?: unknown },
): Promise<D1PreparedStatement[]> {
  const db = c.env.DB;
  const u = c.get('user');
  const motivo = oneOf(b.motivo_rechazo, MOTIVOS_RECHAZO, 'Por qué no sigue');
  const pasa = motivo === 'otra_area';
  const area = pasa ? text(b.area, 'a qué área se pasa', 80) : '';
  const persona = pasa ? (optionalId(b.persona_id, 'Persona') ?? fail(400, 'Elige quién se va a encargar')) : null;
  await comprobarPersona(db, persona, orgDe(u));
  return [
    db
      .prepare(
        `INSERT OR REPLACE INTO orden_rechazos (orden_id, motivo, area, persona_id, recibido) VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(o.id, motivo, area, persona, persona === u.id ? nowStamp() : null),
    ...(persona === null
      ? []
      : sentenciasNotificar(db, {
          ...{ para: [persona], tipo: 'conversacion', salvo: u.id, enlace: `/ordenes/${o.id}` },
          texto: `Te pasan un aviso de ${o.activo_codigo} (${area}): ${o.titulo}`.slice(0, 300),
        })),
  ];
}
