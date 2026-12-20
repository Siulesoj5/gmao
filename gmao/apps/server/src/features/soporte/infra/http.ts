import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { sentenciaAuditoria } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalNumber, param, text } from '../../../shared/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';

/**
 * Acceso del soporte técnico a una organización. Quien da soporte (rol «soporte») no ve ninguna organización por su
 * rol: pide acceso a una, con un motivo y unas horas; un administrador de esa organización lo autoriza, lo deniega o
 * lo revoca. Mientras dura, solo puede consultar, y cada petición queda en la auditoría de la organización.
 * Se monta en /api/soporte.
 */
export const soporte = new Hono<AppEnv>();

export const DECISIONES = ['autorizar', 'denegar', 'revocar'] as const;
/** Lo más que puede durar un acceso de soporte. */
export const HORAS_MAXIMAS = 72;

type Fila = OpResponse<'getSoporteSolicitudes'>[number] & { usuario_id: number };

/** Las solicitudes propias y las de las organizaciones que se administran. */
soporte.get('/solicitudes', async (c) => {
  const u = c.get('user');
  const { results } = await c.env.DB.prepare(
    `SELECT s.id, s.organizacion_id, o.nombre AS organizacion, s.usuario_id, p.nombre AS usuario, s.motivo, s.horas,
       s.estado, s.solicitado, s.resuelto, s.hasta
     FROM accesos_soporte s JOIN organizaciones o ON o.id = s.organizacion_id JOIN usuarios p ON p.id = s.usuario_id
     WHERE s.usuario_id = ? OR s.organizacion_id IN (${u.administra.map((id) => Math.trunc(id)).join(', ') || '0'})
     ORDER BY s.id DESC LIMIT 200`,
  )
    .bind(u.id)
    .all<Omit<Fila, 'puede_resolver' | 'vigente'>>();
  const ahora = nowStamp();
  return reply<'getSoporteSolicitudes'>(
    c,
    results.map(({ usuario_id, ...s }) => ({
      ...s,
      vigente: s.estado === 'autorizado' && s.hasta !== null && s.hasta > ahora,
      puede_resolver: usuario_id !== u.id && u.administra.includes(s.organizacion_id),
    })),
  );
});

/** Pedir acceso a una organización, por su código. Solo los roles «soporte» y «plataforma». */
soporte.post('/solicitudes', async (c) => {
  const u = c.get('user');
  // El soporte y la administración de la plataforma no ven datos de ninguna organización sin un acceso autorizado.
  if (u.rol !== 'soporte' && u.rol !== 'plataforma')
    fail(403, 'Solo el soporte o la administración de la plataforma piden acceso a una organización');
  const db = c.env.DB;
  const b = await readOpBody<'postSoporteSolicitudes'>(c);
  const codigo = text(b.codigo, 'el código de la organización', 40).toUpperCase();
  const org = await db
    .prepare("SELECT id, nombre FROM organizaciones WHERE upper(codigo) = ? AND estado <> 'eliminada'")
    .bind(codigo)
    .first<{ id: number; nombre: string }>();
  if (!org) fail(404, 'No hay ninguna organización con ese código');
  const horas = Math.round(optionalNumber(b.horas, 'Horas', 1, HORAS_MAXIMAS) ?? 4);
  const motivo = text(b.motivo, 'el motivo', 500);
  const fila = await db
    .prepare(
      'INSERT INTO accesos_soporte (organizacion_id, usuario_id, motivo, horas) VALUES (?, ?, ?, ?) RETURNING id',
    )
    .bind(org.id, u.id, motivo, horas)
    .first<{ id: number }>();
  await db.batch([
    sentenciaAuditoria(db, {
      organizacion_id: org.id,
      usuario_id: u.id,
      accion: 'soporte.solicitud',
      detalle: `${horas} h: ${motivo}`,
    }),
    ...sentenciasNotificar(db, {
      para: 'organizaciones.gestionar',
      tipo: 'alarma',
      texto: `${u.nombre} (soporte) pide acceso a ${org.nombre} durante ${horas} h`,
      enlace: '/administracion',
      organizacion: org.id,
    }),
  ]);
  return reply<'postSoporteSolicitudes'>(c, { id: fila!.id }, 201);
});

/**
 * Autorizar, denegar o revocar. Resuelve un administrador de la organización (nunca quien la pidió); quien la pidió
 * puede revocarla él mismo para terminar antes.
 */
soporte.post('/solicitudes/:id/resolver', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const s = await db
    .prepare('SELECT id, organizacion_id, usuario_id, horas, estado FROM accesos_soporte WHERE id = ?')
    .bind(param(c))
    .first<{ id: number; organizacion_id: number; usuario_id: number; horas: number; estado: string }>();
  const administra = s ? u.administra.includes(s.organizacion_id) : false;
  if (!s || (!administra && s.usuario_id !== u.id)) fail(404, 'Esa solicitud no existe');
  const b = await readOpBody<'postSoporteSolicitudesByIdResolver'>(c);
  const decision = oneOf(b.decision, DECISIONES, 'Decisión');
  if (decision !== 'revocar' && (s.usuario_id === u.id || !administra))
    fail(403, 'La autoriza o la deniega un administrador de la organización');
  if (decision === 'revocar' ? s.estado !== 'autorizado' : s.estado !== 'solicitado')
    fail(409, 'Esa solicitud ya está resuelta');
  const ahora = new Date();
  const estado = ({ autorizar: 'autorizado', denegar: 'denegado', revocar: 'revocado' } as const)[decision];
  const hasta = decision === 'autorizar' ? nowStamp(new Date(ahora.getTime() + s.horas * 3_600_000)) : null;
  await db.batch([
    db
      .prepare(
        `UPDATE accesos_soporte SET estado = ?, resuelto_por = ?, resuelto = ?,
           hasta = CASE WHEN ? = 'revocado' THEN ? ELSE ? END WHERE id = ?`,
      )
      .bind(estado, u.id, nowStamp(ahora), estado, nowStamp(ahora), hasta, s.id),
    sentenciaAuditoria(db, {
      organizacion_id: s.organizacion_id,
      usuario_id: u.id,
      accion: `soporte.${estado}`,
      detalle: `Solicitud ${s.id}${hasta ? `, hasta ${hasta} UTC` : ''}`,
    }),
  ]);
  return reply<'postSoporteSolicitudesByIdResolver'>(c, { ok: true, estado, hasta });
});
