import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, orgDe } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { isoDate, optionalId, param } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { comprobarPersona } from '../../mejora/infra/http.ts';

/**
 * Quién no está unos días y a quién le llegan sus avisos mientras. Lo apunta quien planifica. No se pide ni se guarda el
 * motivo. Se monta en /api/ausencias.
 */
export const ausencias = new Hono<AppEnv>();
ausencias.use('*', conPermiso('ordenes.planificar'));

type R = OpResponse<'getAusencias'>[number];

ausencias.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT x.id, x.usuario_id, u.nombre AS persona, x.desde, x.hasta, x.suplente_id, s.nombre AS suplente,
       (SELECT COUNT(*) FROM ordenes o JOIN activos a ON a.id = o.activo_id
        WHERE o.asignado_id = x.usuario_id AND a.organizacion_id = x.organizacion_id
          AND o.estado IN ('asignada', 'en_curso', 'en_espera')) AS ordenes_abiertas
     FROM ausencias x JOIN usuarios u ON u.id = x.usuario_id LEFT JOIN usuarios s ON s.id = x.suplente_id
     WHERE x.organizacion_id = ? AND x.hasta >= date('now') ORDER BY x.desde, u.nombre`,
  )
    .bind(orgDe(c.get('user')))
    .all<R>();
  return reply<'getAusencias'>(c, results);
});

ausencias.post('/', async (c) => {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const b = await readOpBody<'postAusencias'>(c);
  const persona = optionalId(b.usuario_id, 'Persona') ?? fail(400, 'Elige quién no va a estar');
  const suplente = optionalId(b.suplente_id, 'Suplente');
  const desde = isoDate(b.desde) ?? fail(400, 'Pon el primer día');
  const hasta = isoDate(b.hasta) ?? fail(400, 'Pon el último día');
  if (hasta < desde) fail(400, 'El último día es anterior al primero');
  if (hasta < new Date().toISOString().slice(0, 10)) fail(400, 'Esos días ya han pasado');
  if (persona === suplente) fail(400, 'Una persona no se sustituye a sí misma');
  await comprobarPersona(db, persona, org);
  await comprobarPersona(db, suplente, org);
  // Los avisos dicen la máquina y la avería: no van a quien no puede ver todas.
  if (
    suplente !== null &&
    (await db.prepare('SELECT 1 FROM usuario_activos WHERE usuario_id = ?').bind(suplente).first())
  )
    fail(400, 'Esa persona solo ve algunas máquinas y no puede sustituir a otra');
  const libre = `NOT EXISTS (SELECT 1 FROM ausencias WHERE organizacion_id = ? AND usuario_id = ?
    AND desde <= ? AND hasta >= ?)`;
  const falta = (quien: number) =>
    db.prepare(`SELECT ${libre} AS libre`).bind(org, quien, hasta, desde).first<{ libre: 0 | 1 }>();
  if (!(await falta(persona))!.libre) fail(409, 'Ya consta que esa persona no está alguno de esos días');
  if (suplente !== null && !(await falta(suplente))!.libre)
    fail(409, 'Quien le sustituye tampoco está alguno de esos días');
  await db.batch([
    exigir(db, libre, org, persona, hasta, desde),
    db
      .prepare(
        `INSERT INTO ausencias (organizacion_id, usuario_id, desde, hasta, suplente_id, creado_por_id)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(org, persona, desde, hasta, suplente, c.get('user').id),
    auditar(c, { organizacion_id: org, accion: 'ausencia.alta', objeto: `usuario:${persona}` }),
  ]);
  return reply<'postAusencias'>(c, { ok: true }, 201);
});

/** Ha vuelto antes, o se apuntó por error. */
ausencias.delete('/:id', async (c) => {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const x =
    (await db
      .prepare('SELECT usuario_id FROM ausencias WHERE id = ? AND organizacion_id = ?')
      .bind(param(c), org)
      .first<{ usuario_id: number }>()) ?? fail(404, 'Esa ausencia no existe');
  await db.batch([
    db.prepare('DELETE FROM ausencias WHERE id = ? AND organizacion_id = ?').bind(param(c), org),
    auditar(c, { organizacion_id: org, accion: 'ausencia.baja', objeto: `usuario:${x.usuario_id}` }),
  ]);
  return reply<'deleteAusenciasById'>(c, { ok: true });
});
