import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, optionalNumber, param, text } from '../../../shared/http.ts';
import { rolesCon, sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { administrada } from '../../organizaciones/infra/comun.ts';
import { estadoEmergencia, HORAS_MAXIMAS_EMERGENCIA } from '../domain/reglas.ts';

/**
 * Acceso de emergencia: una persona designada antes por quien administra la organización amplía sus permisos unas
 * horas, con un motivo, cuando no hay nadie que administre. Se avisa a todos los administradores, lo que cambia queda
 * en la auditoría y otra persona lo revisa después. Se monta en /api.
 */
export const emergencia = new Hono<AppEnv>();

interface Acceso {
  id: number;
  organizacion_id: number;
  usuario_id: number;
  motivo: string;
  desde: string;
  hasta: string;
  terminado: string | null;
  revisado: string | null;
}

/** Quien administra la organización: por su rol en ella o en una de arriba, o por un alcance de administración. */
async function administradores(db: D1Database, org: number): Promise<number[]> {
  const roles = rolesCon('organizaciones.gestionar');
  const { results } = await db
    .prepare(
      `WITH RECURSIVE arriba(id, padre_id) AS (
         SELECT id, padre_id FROM organizaciones WHERE id = ?1
         UNION SELECT o.id, o.padre_id FROM organizaciones o JOIN arriba a ON o.id = a.padre_id)
       SELECT r.usuario_id AS id FROM relaciones r JOIN arriba a ON a.id = r.organizacion_id
         WHERE r.estado = 'activa' AND (r.hasta IS NULL OR r.hasta > ?2)
           AND r.rol IN (${roles.map((r) => `'${r}'`).join(', ')})
       UNION SELECT x.usuario_id FROM administradores x JOIN arriba a ON a.id = x.organizacion_id
         WHERE instr(',' || x.permisos || ',', ',organizaciones.gestionar,') > 0`,
    )
    .bind(org, nowStamp())
    .all<{ id: number }>();
  return results.map((r) => r.id);
}

async function buscar(db: D1Database, id: number): Promise<Acceso> {
  const a = await db
    .prepare(
      `SELECT id, organizacion_id, usuario_id, motivo, desde, hasta, terminado, revisado
       FROM accesos_emergencia WHERE id = ?`,
    )
    .bind(id)
    .first<Acceso>();
  return a ?? fail(404, 'Ese acceso de emergencia no existe');
}

/** Lo que puede hacer aquí la propia persona: activarlo, terminarlo o esperar a que se revise el anterior. */
emergencia.get('/emergencia', async (c) => {
  const u = c.get('user');
  const a = await c.env.DB.prepare(
    `SELECT id, motivo, desde, hasta, terminado, revisado FROM accesos_emergencia
     WHERE usuario_id = ? AND organizacion_id = ? AND revisado IS NULL`,
  )
    .bind(u.id, orgDe(u))
    .first<Omit<Acceso, 'usuario_id' | 'organizacion_id'>>();
  return reply<'getEmergencia'>(c, {
    designada: u.emergencia.designada,
    horas_maximas: HORAS_MAXIMAS_EMERGENCIA,
    acceso: a
      ? {
          id: a.id,
          motivo: a.motivo,
          desde: a.desde,
          hasta: a.terminado ?? a.hasta,
          estado: estadoEmergencia(a, nowStamp()),
        }
      : null,
  });
});

emergencia.post('/emergencia', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const org = u.org;
  if (!org || !u.emergencia.designada || u.tecnica)
    return fail(403, 'No estás entre las personas designadas para una emergencia en esta organización');
  const b = await readOpBody<'postEmergencia'>(c);
  const motivo = text(b.motivo, 'el motivo', 300);
  const horas = optionalNumber(b.horas, 'Horas', 0.5, HORAS_MAXIMAS_EMERGENCIA) ?? HORAS_MAXIMAS_EMERGENCIA;
  const ahora = new Date();
  const hasta = nowStamp(new Date(ahora.getTime() + horas * 3_600_000));
  // El índice único de la tabla impide un segundo acceso sin revisar, también si llegan dos peticiones a la vez.
  const fila = await db
    .prepare(
      `INSERT INTO accesos_emergencia (organizacion_id, usuario_id, motivo, desde, hasta)
       SELECT organizacion_id, usuario_id, ?, ?, ? FROM personas_emergencia
       WHERE organizacion_id = ? AND usuario_id = ? ON CONFLICT DO NOTHING RETURNING id`,
    )
    .bind(motivo, nowStamp(ahora), hasta, org.id, u.id)
    .first<{ id: number }>();
  if (!fila)
    return fail(409, 'Tienes un acceso de emergencia sin revisar: antes lo tiene que revisar quien administra');
  await db.batch([
    auditar(c, {
      accion: 'emergencia.activada',
      objeto: `emergencia:${fila.id}`,
      detalle: `Hasta ${hasta} UTC`,
      motivo,
    }),
    ...sentenciasNotificar(db, {
      para: await administradores(db, org.id),
      tipo: 'alarma',
      texto: `${u.nombre} ha activado un acceso de emergencia en ${org.nombre}: ${motivo}`,
      enlace: `/administracion?org=${org.id}`,
      salvo: u.id,
    }),
  ]);
  return reply<'postEmergencia'>(c, { id: fila.id, hasta }, 201);
});

/** Terminarlo antes de tiempo: quien lo activó o quien administra la organización. */
emergencia.post('/emergencia/:id/terminar', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const a = await buscar(db, param(c));
  if (a.usuario_id !== u.id && !u.administra.includes(a.organizacion_id))
    fail(404, 'Ese acceso de emergencia no existe');
  const ahora = nowStamp();
  if (estadoEmergencia(a, ahora) !== 'en_curso') fail(409, 'Ese acceso de emergencia ya ha terminado');
  await db.batch([
    db
      .prepare('UPDATE accesos_emergencia SET terminado = ?, terminado_por = ? WHERE id = ? AND terminado IS NULL')
      .bind(ahora, u.id, a.id),
    auditar(c, {
      accion: 'emergencia.terminada',
      objeto: `emergencia:${a.id}`,
      organizacion_id: a.organizacion_id,
    }),
  ]);
  return reply<'postEmergenciaByIdTerminar'>(c, { ok: true });
});

/** La revisión posterior: la hace otra persona que administre, cuando ya ha terminado. */
emergencia.post('/emergencia/:id/revisar', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const a = await buscar(db, param(c));
  if (!u.administra.includes(a.organizacion_id)) fail(404, 'Ese acceso de emergencia no existe');
  if (a.usuario_id === u.id) fail(403, 'Lo tiene que revisar otra persona');
  const b = await readOpBody<'postEmergenciaByIdRevisar'>(c);
  if (typeof b.justificado !== 'boolean') return fail(400, 'Di si estaba justificado');
  const nota = text(b.nota, 'qué has comprobado', 500);
  const ahora = nowStamp();
  const estado = estadoEmergencia(a, ahora);
  if (estado === 'en_curso') fail(409, 'Todavía está en curso: termínalo antes de revisarlo');
  if (estado === 'revisado') fail(409, 'Ya está revisado');
  await db.batch([
    db
      .prepare(
        `UPDATE accesos_emergencia SET revisado = ?, revisado_por = ?, justificado = ?, nota = ?
         WHERE id = ? AND revisado IS NULL`,
      )
      .bind(ahora, u.id, b.justificado ? 1 : 0, nota, a.id),
    auditar(c, {
      accion: 'emergencia.revisada',
      objeto: `emergencia:${a.id}`,
      detalle: b.justificado ? 'Justificado' : 'No justificado',
      motivo: nota,
      organizacion_id: a.organizacion_id,
    }),
  ]);
  return reply<'postEmergenciaByIdRevisar'>(c, { ok: true });
});

type Panel = OpResponse<'getOrganizacionesByIdEmergencia'>;

/** Para quien administra: a quién se ha designado, a quién se puede designar y los accesos que ha habido. */
emergencia.get('/organizaciones/:id/emergencia', async (c) => {
  const u = c.get('user');
  const { org } = await administrada(c);
  const ahora = nowStamp();
  const [personas, accesos] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT u.id, u.nombre, p.usuario_id IS NOT NULL AS designada FROM relaciones r
       JOIN usuarios u ON u.id = r.usuario_id
       LEFT JOIN personas_emergencia p ON p.usuario_id = u.id AND p.organizacion_id = r.organizacion_id
       WHERE r.organizacion_id = ? AND r.estado = 'activa' AND (r.hasta IS NULL OR r.hasta > ?)
         AND u.activo = 1 AND u.tecnica = 0 ORDER BY u.nombre`,
    ).bind(org.id, ahora),
    c.env.DB.prepare(
      `SELECT a.id, a.usuario_id, u.nombre AS usuario, a.motivo, a.desde, a.hasta, a.terminado, a.revisado,
         v.nombre AS revisado_por, a.justificado, a.nota
       FROM accesos_emergencia a JOIN usuarios u ON u.id = a.usuario_id LEFT JOIN usuarios v ON v.id = a.revisado_por
       WHERE a.organizacion_id = ? ORDER BY a.id DESC LIMIT 100`,
    ).bind(org.id),
  ]);
  const filas = (accesos?.results ?? []) as (Acceso & {
    usuario: string;
    revisado_por: string | null;
    justificado: number | null;
    nota: string;
  })[];
  return reply<'getOrganizacionesByIdEmergencia'>(c, {
    personas: ((personas?.results ?? []) as { id: number; nombre: string; designada: number }[]).map((p) => ({
      ...p,
      designada: Boolean(p.designada),
    })),
    accesos: filas.map((a): Panel['accesos'][number] => ({
      id: a.id,
      usuario_id: a.usuario_id,
      usuario: a.usuario,
      motivo: a.motivo,
      desde: a.desde,
      hasta: a.terminado ?? a.hasta,
      estado: estadoEmergencia(a, ahora),
      puede_revisar: a.usuario_id !== u.id,
      revisado: a.revisado,
      revisado_por: a.revisado_por,
      justificado: a.justificado === null ? null : Boolean(a.justificado),
      nota: a.nota,
    })),
  });
});

/** Designar a una persona de la organización, o dejar de hacerlo (y entonces termina lo que tuviera en curso). */
emergencia.put('/organizaciones/:id/emergencia/personas/:persona', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const { org } = await administrada(c);
  const persona = param(c, 'persona');
  if (persona === u.id) fail(400, 'No puedes designarte a ti mismo');
  const b = await readOpBody<'putOrganizacionesByIdEmergenciaPersonasByPersona'>(c);
  if (typeof b.designada !== 'boolean') return fail(400, 'Di si queda designada');
  const ahora = nowStamp();
  if (b.designada) {
    const vale = await db
      .prepare(
        `SELECT 1 FROM relaciones r JOIN usuarios x ON x.id = r.usuario_id
         WHERE r.organizacion_id = ? AND r.usuario_id = ? AND r.estado = 'activa'
           AND (r.hasta IS NULL OR r.hasta > ?) AND x.activo = 1 AND x.tecnica = 0`,
      )
      .bind(org.id, persona, ahora)
      .first();
    if (!vale) fail(400, 'Solo se designa a una persona activa de esta organización');
  }
  await db.batch([
    ...(b.designada
      ? [
          db
            .prepare(
              `INSERT INTO personas_emergencia (organizacion_id, usuario_id, designada_por) VALUES (?, ?, ?)
               ON CONFLICT DO NOTHING`,
            )
            .bind(org.id, persona, u.id),
        ]
      : [
          db
            .prepare('DELETE FROM personas_emergencia WHERE organizacion_id = ? AND usuario_id = ?')
            .bind(org.id, persona),
          db
            .prepare(
              `UPDATE accesos_emergencia SET terminado = ?, terminado_por = ?
               WHERE organizacion_id = ? AND usuario_id = ? AND terminado IS NULL AND hasta > ?`,
            )
            .bind(ahora, u.id, org.id, persona, ahora),
        ]),
    auditar(c, {
      accion: b.designada ? 'emergencia.designada' : 'emergencia.retirada',
      objeto: `usuario:${persona}`,
      organizacion_id: org.id,
    }),
    ...sentenciasNotificar(db, {
      para: [persona],
      tipo: 'alarma',
      texto: b.designada
        ? `Te han designado para activar un acceso de emergencia en ${org.nombre}`
        : `Ya no puedes activar un acceso de emergencia en ${org.nombre}`,
      enlace: '/cuenta',
    }),
  ]);
  return reply<'putOrganizacionesByIdEmergenciaPersonasByPersona'>(c, { ok: true });
});
