import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';

/**
 * Si un trabajo es un gasto del año o una inversión. Lo propone quien planifica y lo decide quien lleva los costes,
 * porque depende de las normas contables de cada empresa. Se monta en /api/costes.
 */
export const inversion = new Hono<AppEnv>();

const ordenDe = async (db: D1Database, id: number, u: SessionUser) =>
  (await db
    .prepare(
      `SELECT o.id, o.titulo, o.estado, x.estado AS inversion FROM ordenes o JOIN activos a ON a.id = o.activo_id
       LEFT JOIN orden_inversiones x ON x.orden_id = o.id WHERE o.id = ? AND ${filtroActivos(u)}`,
    )
    .bind(id)
    .first<{ id: number; titulo: string; estado: string; inversion: 'propuesta' | 'si' | 'no' | null }>()) ??
  fail(404, 'Esa orden no existe');

inversion.get('/ordenes/:id/inversion', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const o = await ordenDe(db, param(c), u);
  const x = await db
    .prepare(
      `SELECT x.estado, x.motivo, x.propuesta, p.nombre AS propuesta_por, x.respuesta, x.decidida, q.nombre AS decidida_por
       FROM orden_inversiones x LEFT JOIN usuarios p ON p.id = x.propuesta_por
       LEFT JOIN usuarios q ON q.id = x.decidida_por WHERE x.orden_id = ?`,
    )
    .bind(o.id)
    .first<NonNullable<OpResponse<'getCostesOrdenesByIdInversion'>['inversion']>>();
  const viva = !['cancelada', 'rechazada'].includes(o.estado);
  return reply<'getCostesOrdenesByIdInversion'>(c, {
    puede_proponer: viva && o.inversion !== 'propuesta' && o.inversion !== 'si' && tiene(u, 'ordenes.planificar'),
    puede_decidir: viva && o.inversion === 'propuesta' && tiene(u, 'costes.gestionar'),
    inversion: x,
  });
});

inversion.post('/ordenes/:id/inversion', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const o = await ordenDe(db, param(c), u);
  if (['cancelada', 'rechazada'].includes(o.estado)) fail(409, 'La orden está cancelada');
  if (o.inversion === 'propuesta') fail(409, 'Ya está propuesta');
  if (o.inversion === 'si') fail(409, 'Ya cuenta como inversión');
  const motivo = text((await readOpBody<'postCostesOrdenesByIdInversion'>(c)).motivo, 'por qué es una inversión', 500);
  await db.batch([
    exigir(db, "NOT EXISTS (SELECT 1 FROM orden_inversiones WHERE orden_id = ? AND estado <> 'no')", o.id),
    db
      .prepare(
        `INSERT INTO orden_inversiones (orden_id, estado, motivo, propuesta, propuesta_por) VALUES (?1, 'propuesta', ?2, ?3, ?4)
         ON CONFLICT (orden_id) DO UPDATE SET estado = 'propuesta', motivo = ?2, propuesta = ?3, propuesta_por = ?4,
           respuesta = '', decidida = NULL, decidida_por = NULL`,
      )
      .bind(o.id, motivo, nowStamp(), u.id),
    ...sentenciasNotificar(db, {
      para: 'costes.gestionar',
      organizacion: orgDe(u),
      tipo: 'inversion_propuesta',
      texto: `Se propone contar como inversión la orden ${o.id}: ${o.titulo}`.slice(0, 300),
      enlace: `/ordenes/${o.id}`,
      salvo: u.id,
    }),
    auditar(c, { accion: 'costes.proponer_inversion', modulo: 'costes', objeto: `orden:${o.id}`, motivo }),
  ]);
  return reply<'postCostesOrdenesByIdInversion'>(c, { ok: true }, 201);
});

inversion.post('/ordenes/:id/inversion/decidir', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const o = await ordenDe(db, param(c), u);
  if (o.inversion !== 'propuesta') fail(409, 'No hay nada que decidir');
  const b = await readOpBody<'postCostesOrdenesByIdInversionDecidir'>(c);
  if (typeof b.si !== 'boolean') fail(400, 'Falta decir si es una inversión');
  const respuesta = b.si ? optionalText(b.respuesta, 500) : text(b.respuesta, 'por qué no es una inversión', 500);
  await db.batch([
    exigir(db, "(SELECT estado FROM orden_inversiones WHERE orden_id = ?) = 'propuesta'", o.id),
    db
      .prepare(
        'UPDATE orden_inversiones SET estado = ?, respuesta = ?, decidida = ?, decidida_por = ? WHERE orden_id = ?',
      )
      .bind(b.si ? 'si' : 'no', respuesta, nowStamp(), u.id, o.id),
    auditar(c, {
      ...{ accion: b.si ? 'costes.aceptar_inversion' : 'costes.rechazar_inversion', modulo: 'costes' },
      ...{ objeto: `orden:${o.id}`, motivo: respuesta },
    }),
  ]);
  return reply<'postCostesOrdenesByIdInversionDecidir'>(c, { ok: true });
});
