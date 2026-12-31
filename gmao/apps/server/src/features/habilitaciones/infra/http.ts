import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalDate, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { CLASES, ESTADOS, puedePasar } from '../domain/papeles.ts';
import { buscarPapel, llevaPapeles, LO_QUE_VALE } from './consultas.ts';

/**
 * Los títulos, carnés y autorizaciones de cada persona. Los apunta ella o quien lleva a las personas, y no cuentan hasta
 * que otra persona los comprueba (ADR 0093). Se monta en /api/habilitaciones.
 */
export const habilitaciones = new Hono<AppEnv>();

const IGUAL = 'EXISTS (SELECT 1 FROM usuario_habilitaciones WHERE id = ? AND estado = ?)';
const apuntar = (c: Context<AppEnv>, accion: string, persona: number, detalle: string, motivo = '') =>
  auditar(c, { organizacion_id: orgDe(c.get('user')), accion, objeto: `usuario:${persona}`, detalle, motivo });

const deLaPersona = async (db: D1Database, persona: number) =>
  (
    await db
      .prepare(
        `SELECT h.id, h.tipo, t.nombre, t.normativa AS norma, h.clase, h.numero, h.emisor, h.alcance, h.emitida, h.desde,
           h.caduca, h.estado, h.nota, h.decidida, d.nombre AS decidida_por, h.creado,
           (SELECT COUNT(*) FROM adjuntos a WHERE a.entidad = 'habilitacion' AND a.entidad_id = h.id) AS archivos
         FROM usuario_habilitaciones h JOIN tipos_habilitacion t ON t.codigo = h.tipo
         LEFT JOIN usuarios d ON d.id = h.decidida_por WHERE h.usuario_id = ?
         ORDER BY h.estado = 'retirada', t.nombre, h.id DESC LIMIT 500`,
      )
      .bind(persona)
      .all<OpResponse<'getHabilitacionesMias'>[number]>()
  ).results;

habilitaciones.get('/mias', async (c) =>
  reply<'getHabilitacionesMias'>(c, await deLaPersona(c.env.DB, c.get('user').id)),
);

habilitaciones.get('/personas/:id', async (c) => {
  const id = param(c);
  if (!(await llevaPapeles(c.env.DB, c.get('user'), id))) fail(404, 'Esa persona no existe');
  return reply<'getHabilitacionesPersonasById'>(c, await deLaPersona(c.env.DB, id));
});

async function campos(c: Context<AppEnv>, b: Awaited<ReturnType<typeof readOpBody<'putHabilitacionesById'>>>) {
  const tipo = text(b.tipo, 'qué es', 20);
  const db = c.env.DB;
  const t = await db
    .prepare('SELECT nombre FROM tipos_habilitacion WHERE codigo = ? AND activo = 1')
    .bind(tipo)
    .first<{ nombre: string }>();
  if (!t) fail(400, `La habilitación ${tipo} no existe`);
  const emitida = optionalDate(b.emitida, 'Fecha del papel');
  const desde = optionalDate(b.desde, 'Vale desde') ?? emitida;
  const caduca = optionalDate(b.caduca, 'Caducidad');
  if (emitida !== null && emitida > nowStamp().slice(0, 10)) fail(400, 'La fecha del papel no ha llegado todavía');
  if (desde !== null && caduca !== null && caduca < desde) fail(400, 'No puede caducar antes de empezar a valer');
  return {
    nombre: t.nombre,
    valores: [
      ...[tipo, oneOf(b.clase, CLASES, 'De qué clase es')],
      ...[optionalText(b.numero, 80), optionalText(b.emisor, 160), optionalText(b.alcance, 300)],
      ...[emitida, desde, caduca],
    ],
  };
}

habilitaciones.post('/', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postHabilitaciones'>(c);
  const persona = optionalId(b.usuario_id, 'Persona') ?? u.id;
  if (persona === u.id) requirePermiso(c, 'ordenes.avisar');
  else if (!(await llevaPapeles(db, u, persona))) fail(404, 'Esa persona no existe');
  const f = await campos(c, b);
  const [r] = await db.batch<{ id: number }>([
    db
      .prepare(
        `INSERT INTO usuario_habilitaciones (usuario_id, tipo, clase, numero, emisor, alcance, emitida, desde, caduca,
           estado, creado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pendiente', ?) RETURNING id`,
      )
      .bind(persona, ...f.valores, u.id),
    ...(persona === u.id
      ? sentenciasNotificar(db, {
          ...{ para: 'usuarios.gestionar', organizacion: orgDe(u), salvo: u.id, tipo: 'plan' },
          ...{ texto: `${u.nombre} ha apuntado «${f.nombre}»: falta comprobarlo`, enlace: `/usuarios/${u.id}` },
        })
      : []),
    apuntar(c, 'habilitacion.alta', persona, f.nombre),
  ]);
  return reply<'postHabilitaciones'>(c, { id: r!.results[0]!.id }, 201);
});

const SIN_COMPROBAR = 'Ya está comprobado: si ha cambiado, apunta otro';

habilitaciones.put('/:id', async (c) => {
  const db = c.env.DB;
  const x = await buscarPapel(db, c.get('user'), param(c));
  if (x.estado !== 'pendiente') fail(409, SIN_COMPROBAR);
  const f = await campos(c, await readOpBody<'putHabilitacionesById'>(c));
  await db.batch([
    exigir(db, IGUAL, x.id, 'pendiente'),
    db
      .prepare(
        `UPDATE usuario_habilitaciones SET tipo = ?, clase = ?, numero = ?, emisor = ?, alcance = ?, emitida = ?,
           desde = ?, caduca = ? WHERE id = ?`,
      )
      .bind(...f.valores, x.id),
    apuntar(c, 'habilitacion.cambio', x.usuario_id, f.nombre),
  ]);
  return reply<'putHabilitacionesById'>(c, { ok: true });
});

/** Comprobar, suspender o retirar. Nadie decide sobre lo suyo. */
habilitaciones.post('/:id/estado', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const x = await buscarPapel(db, u, param(c));
  if (x.usuario_id === u.id) fail(403, 'Es tuyo: lo tiene que comprobar otra persona');
  const b = await readOpBody<'postHabilitacionesByIdEstado'>(c);
  const a = oneOf(b.estado, ESTADOS, 'Qué se decide');
  if (!puedePasar(x.estado, a)) fail(409, 'Eso ya no se puede hacer: vuelve a abrir la ficha');
  const conArchivo = await db
    .prepare("SELECT 1 FROM adjuntos WHERE entidad = 'habilitacion' AND entidad_id = ?")
    .bind(x.id)
    .first();
  const nota =
    a === 'valida' && x.estado === 'pendiente' && conArchivo
      ? optionalText(b.nota, 300)
      : text(b.nota, a === 'valida' ? 'qué has visto para darlo por bueno' : 'por qué', 300);
  const DICHO = { valida: 'ya vale', suspendida: 'suspendido', retirada: 'retirado', pendiente: '' } as const;
  await db.batch([
    exigir(db, IGUAL, x.id, x.estado),
    db
      .prepare('UPDATE usuario_habilitaciones SET estado = ?, nota = ?, decidida = ?, decidida_por = ? WHERE id = ?')
      .bind(a, nota, nowStamp(), u.id, x.id),
    ...sentenciasNotificar(db, {
      ...{ para: [x.usuario_id], tipo: 'plan', enlace: '/cuenta' },
      texto: `«${x.nombre}»: ${DICHO[a]}. ${nota}`.trim().slice(0, 300),
    }),
    apuntar(c, `habilitacion.${a}`, x.usuario_id, x.nombre, nota),
  ]);
  return reply<'postHabilitacionesByIdEstado'>(c, {
    ordenes: a === 'valida' ? [] : await ordenesSinPapel(db, x.usuario_id, x.tipo),
  });
});

/** Las órdenes sin acabar que tiene esa persona en máquinas que piden algo que ya no tiene. */
const ordenesSinPapel = async (db: D1Database, persona: number, tipo: string) =>
  (
    await db
      .prepare(
        `SELECT o.id, o.titulo FROM ordenes o JOIN activo_habilitaciones q ON q.activo_id = o.activo_id AND q.tipo = ?2
         WHERE o.asignado_id = ?1 AND o.estado IN ('asignada', 'en_curso', 'en_espera')
           AND NOT EXISTS (SELECT 1 FROM ${LO_QUE_VALE} v WHERE v.usuario_id = ?1 AND v.tipo = ?2
             AND (v.caduca IS NULL OR v.caduca >= date('now'))) ORDER BY o.id LIMIT 200`,
      )
      .bind(persona, tipo)
      .all<{ id: number; titulo: string }>()
  ).results;

/** Borrar lo que se apuntó mal. Lo que ya se comprobó no se borra: se retira. */
habilitaciones.delete('/:id', async (c) => {
  const db = c.env.DB;
  const x = await buscarPapel(db, c.get('user'), param(c));
  if (x.estado !== 'pendiente') fail(409, 'Ya está comprobado: no se borra, se retira');
  await db.batch([
    exigir(db, IGUAL, x.id, 'pendiente'),
    db.prepare("DELETE FROM adjuntos WHERE entidad = 'habilitacion' AND entidad_id = ?").bind(x.id),
    db.prepare('DELETE FROM usuario_habilitaciones WHERE id = ?').bind(x.id),
    apuntar(c, 'habilitacion.borrado', x.usuario_id, x.nombre),
  ]);
  return reply<'deleteHabilitacionesById'>(c, { ok: true });
});
