import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { sentenciaAuditoria } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalNumber, param, text } from '../../../shared/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { esPermiso, type Permiso, PERMISOS_SOPORTE_ESCRITURA } from '../../usuarios/domain/roles.ts';

/**
 * Acceso del soporte técnico a una organización. Quien da soporte (rol «soporte») no ve ninguna organización por su
 * rol: pide acceso a una, con un motivo y unas horas; un administrador de esa organización lo autoriza, lo deniega o
 * lo revoca. Mientras dura, solo puede consultar, y cada petición queda en la auditoría de la organización. Si
 * necesita cambiar algo, lo pide (qué permisos y por qué) y el administrador lo autoriza de forma expresa: todo, una
 * parte o nada (ADR 0201). Nunca dar acceso a otros, cambiar la organización, tocar lo común ni ver la auditoría.
 * Se monta en /api/soporte.
 */
export const soporte = new Hono<AppEnv>();

export const DECISIONES = ['autorizar', 'denegar', 'revocar'] as const;
/** Lo más que puede durar un acceso de soporte. */
export const HORAS_MAXIMAS = 72;

type Fila = OpResponse<'getSoporteSolicitudes'>[number];

/** Permisos de escritura pedidos o autorizados: de los que puede llegar a tener el soporte, sin repetir. */
function leerEscritura(v: unknown): Permiso[] | null {
  if (v === undefined || v === null) return null;
  if (!Array.isArray(v) || v.length > PERMISOS_SOPORTE_ESCRITURA.length) fail(400, 'Permisos de escritura no válidos');
  const fuera = v.filter((p) => !esPermiso(p) || !PERMISOS_SOPORTE_ESCRITURA.includes(p));
  if (fuera.length) fail(400, `El soporte no puede tener ${fuera.map(String).join(', ')}`);
  const lista = PERMISOS_SOPORTE_ESCRITURA.filter((p) => v.includes(p));
  return lista.length ? lista : null;
}
const lista = (v: string | null): Permiso[] => (v ? (JSON.parse(v) as unknown[]).filter(esPermiso) : []);

/** Las solicitudes propias y las de las organizaciones que se administran. */
soporte.get('/solicitudes', async (c) => {
  const u = c.get('user');
  const { results } = await c.env.DB.prepare(
    `SELECT s.id, s.organizacion_id, o.nombre AS organizacion, s.usuario_id, p.nombre AS usuario, s.motivo, s.horas,
       s.estado, s.solicitado, s.resuelto, s.hasta, s.escritura_pedida, s.escritura
     FROM accesos_soporte s JOIN organizaciones o ON o.id = s.organizacion_id JOIN usuarios p ON p.id = s.usuario_id
     WHERE s.usuario_id = ? OR s.organizacion_id IN (${u.administra.map((id) => Math.trunc(id)).join(', ') || '0'})
     ORDER BY s.id DESC LIMIT 200`,
  )
    .bind(u.id)
    .all<
      Omit<Fila, 'puede_resolver' | 'vigente' | 'escritura_pedida' | 'escritura'> & {
        escritura_pedida: string | null;
        escritura: string | null;
      }
    >();
  const ahora = nowStamp();
  return reply<'getSoporteSolicitudes'>(
    c,
    results.map((s) => ({
      ...s,
      escritura_pedida: lista(s.escritura_pedida),
      escritura: lista(s.escritura),
      vigente: s.estado === 'autorizado' && s.hasta !== null && s.hasta > ahora,
      puede_resolver: s.usuario_id !== u.id && u.administra.includes(s.organizacion_id),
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
  // Por defecto, solo mirar. Lo que pida cambiar se dice aquí y lo autoriza la organización.
  const escritura = leerEscritura(b.escritura);
  const fila = await db
    .prepare(
      `INSERT INTO accesos_soporte (organizacion_id, usuario_id, motivo, horas, escritura_pedida)
       VALUES (?, ?, ?, ?, ?) RETURNING id`,
    )
    .bind(org.id, u.id, motivo, horas, escritura ? JSON.stringify(escritura) : null)
    .first<{ id: number }>();
  await db.batch([
    sentenciaAuditoria(db, {
      organizacion_id: org.id,
      usuario_id: u.id,
      accion: 'soporte.solicitud',
      detalle: `${horas} h${escritura ? `, pide cambiar (${escritura.join(', ')})` : ''}: ${motivo}`,
    }),
    ...sentenciasNotificar(db, {
      para: 'organizaciones.gestionar',
      tipo: 'alarma',
      texto: `${u.nombre} (soporte) pide acceso a ${org.nombre} durante ${horas} h${escritura ? ', y poder cambiar datos' : ''}`,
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
    .prepare(
      'SELECT id, organizacion_id, usuario_id, horas, estado, escritura_pedida FROM accesos_soporte WHERE id = ?',
    )
    .bind(param(c))
    .first<{
      id: number;
      organizacion_id: number;
      usuario_id: number;
      horas: number;
      estado: string;
      escritura_pedida: string | null;
    }>();
  const administra = s ? u.administra.includes(s.organizacion_id) : false;
  if (!s || (!administra && s.usuario_id !== u.id)) fail(404, 'Esa solicitud no existe');
  const b = await readOpBody<'postSoporteSolicitudesByIdResolver'>(c);
  const decision = oneOf(b.decision, DECISIONES, 'Decisión');
  if (decision !== 'revocar' && (s.usuario_id === u.id || !administra))
    fail(403, 'La autoriza o la deniega un administrador de la organización');
  if (decision === 'revocar' ? s.estado !== 'autorizado' : s.estado !== 'solicitado')
    fail(409, 'Esa solicitud ya está resuelta');
  // La escritura se autoriza de forma expresa, y solo de lo que se pidió: sin decirla, el acceso es de solo lectura.
  const escritura = decision === 'autorizar' ? leerEscritura(b.escritura) : null;
  if (b.escritura !== undefined && decision !== 'autorizar') fail(400, 'La escritura solo se autoriza al autorizar');
  const pedida = lista(s.escritura_pedida);
  const deMas = (escritura ?? []).filter((p) => !pedida.includes(p));
  if (deMas.length) fail(400, `No se pidió poder cambiar ${deMas.join(', ')}`);
  const ahora = new Date();
  const estado = ({ autorizar: 'autorizado', denegar: 'denegado', revocar: 'revocado' } as const)[decision];
  const hasta = decision === 'autorizar' ? nowStamp(new Date(ahora.getTime() + s.horas * 3_600_000)) : null;
  await db.batch([
    db
      .prepare(
        `UPDATE accesos_soporte SET estado = ?, resuelto_por = ?, resuelto = ?,
           hasta = CASE WHEN ? = 'revocado' THEN ? ELSE ? END,
           escritura = CASE WHEN ? = 'autorizado' THEN ? ELSE escritura END WHERE id = ?`,
      )
      .bind(
        estado,
        u.id,
        nowStamp(ahora),
        estado,
        nowStamp(ahora),
        hasta,
        estado,
        escritura ? JSON.stringify(escritura) : null,
        s.id,
      ),
    sentenciaAuditoria(db, {
      organizacion_id: s.organizacion_id,
      usuario_id: u.id,
      accion: `soporte.${estado}`,
      detalle: `Solicitud ${s.id}${hasta ? `, hasta ${hasta} UTC` : ''}${
        decision === 'autorizar' ? (escritura ? `, puede cambiar (${escritura.join(', ')})` : ', solo mirar') : ''
      }`,
    }),
    // Que el soporte pueda cambiar datos lo saben todos los que administran la organización, no solo quien lo autoriza.
    ...(escritura
      ? sentenciasNotificar(db, {
          para: 'organizaciones.gestionar',
          tipo: 'alarma',
          texto: `${u.nombre} ha autorizado al soporte a cambiar datos durante ${s.horas} h`,
          enlace: '/administracion',
          organizacion: s.organizacion_id,
          salvo: u.id,
        })
      : []),
  ]);
  return reply<'postSoporteSolicitudesByIdResolver'>(c, { ok: true, estado, hasta });
});
