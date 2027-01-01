import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { comprobarCuotaAlta } from '../../derechos/infra/repo.ts';
import { type Evento, fechaEfectiva, type TipoEvento } from '../domain/vida.ts';
import { buscarActivo } from './d1-repo.ts';

/** Historial de vida de la máquina, baja y reactivación. Se monta en /api/activos. */
export const vida = new Hono<AppEnv>();
vida.use('*', conPermiso('activos.ver'));

const hoy = () => nowStamp().slice(0, 10);

export const sentenciaEvento = (
  c: Context<AppEnv>,
  activoId: number,
  e: Evento & { fecha: string; motivo: string },
): D1PreparedStatement =>
  c.env.DB.prepare(
    `INSERT INTO activo_eventos (activo_id, tipo, fecha, antes, despues, motivo, usuario_id) VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).bind(activoId, e.tipo, e.fecha, e.antes, e.despues, e.motivo, c.get('user').id);

vida.get('/:id/eventos', async (c) => {
  const a = await buscarActivo(c.env.DB, param(c), c.get('user'));
  const { results } = await c.env.DB.prepare(
    `SELECT e.id, e.tipo, e.fecha, e.antes, e.despues, e.motivo, u.nombre AS persona, e.creado
     FROM activo_eventos e LEFT JOIN usuarios u ON u.id = e.usuario_id
     WHERE e.activo_id = ? ORDER BY e.fecha DESC, e.id DESC LIMIT 200`,
  )
    .bind(a.id)
    .all<{
      id: number;
      tipo: TipoEvento;
      fecha: string;
      antes: string;
      despues: string;
      motivo: string;
      persona: string | null;
      creado: string;
    }>();
  return reply<'getActivosByIdEventos'>(c, results);
});

/** Lo que se queda a medias si se da de baja: órdenes sin acabar, planes en uso y máquinas que forman parte de ella. */
async function pendientes(db: D1Database, id: number) {
  const n = await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM ordenes WHERE activo_id = ?1 AND estado NOT IN ('terminada', 'cerrada', 'cancelada')) AS ordenes,
         (SELECT COUNT(*) FROM planes WHERE activo_id = ?1 AND activo = 1) AS planes,
         (SELECT COUNT(*) FROM activos WHERE padre_id = ?1 AND estado <> 'baja') AS partes`,
    )
    .bind(id)
    .first<{ ordenes: number; planes: number; partes: number }>();
  return n!;
}

vida.get('/:id/pendientes', async (c) => {
  const a = await buscarActivo(c.env.DB, param(c), c.get('user'));
  return reply<'getActivosByIdPendientes'>(c, await pendientes(c.env.DB, a.id));
});

/**
 * Baja: conserva la máquina y su historial, y para sus planes. Con órdenes sin acabar o máquinas que forman parte de
 * ella hay que decir que se sabe (`con_pendientes`).
 */
vida.post('/:id/baja', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const a = await buscarActivo(db, param(c), c.get('user'));
  if (a.estado === 'baja') fail(409, 'Esta máquina ya está de baja');
  const b = await readOpBody<'postActivosByIdBaja'>(c);
  const puesto = await db
    .prepare(
      'SELECT p.codigo FROM posicion_ocupaciones x JOIN posiciones p ON p.id = x.posicion_id WHERE x.activo_id = ? AND x.hasta IS NULL',
    )
    .bind(a.id)
    .first<string>('codigo');
  if (puesto) fail(409, `Está en el puesto ${puesto}: sácala o cámbiala antes por otra`);
  const motivo = text(b.motivo, 'el motivo', 300);
  const destino = text(b.destino, 'qué se hace con ella', 200);
  const fecha = fechaEfectiva(b.fecha, hoy());
  const p = await pendientes(db, a.id);
  if ((p.ordenes || p.partes) && b.con_pendientes !== true)
    fail(409, `Tiene ${p.ordenes} órdenes sin acabar y ${p.partes} máquinas que forman parte de ella: confírmalo`);
  await db.batch([
    exigir(db, '(SELECT version FROM activos WHERE id = ?) = ?', a.id, a.version),
    db.prepare("UPDATE activos SET estado = 'baja', version = version + 1 WHERE id = ?").bind(a.id),
    db.prepare('UPDATE planes SET activo = 0 WHERE activo_id = ?').bind(a.id),
    sentenciaEvento(c, a.id, { tipo: 'baja', fecha, antes: a.ubicacion, despues: destino, motivo }),
    auditar(c, {
      accion: 'activo.baja',
      objeto: `activo:${a.id}`,
      detalle: `${a.codigo}. Órdenes sin acabar: ${p.ordenes}. Planes parados: ${p.planes}. Partes: ${p.partes}`,
      motivo,
    }),
  ]);
  return reply<'postActivosByIdBaja'>(c, { ok: true });
});

/** Vuelve a estar en uso. Sus planes siguen parados: hay que revisarlos y ponerlos en uso uno a uno. */
vida.post('/:id/reactivar', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const a = await buscarActivo(db, param(c), c.get('user'));
  if (a.estado !== 'baja') fail(409, 'Esta máquina no está de baja');
  const b = await readOpBody<'postActivosByIdReactivar'>(c);
  const motivo = text(b.motivo, 'el motivo', 300);
  const fecha = fechaEfectiva(b.fecha, hoy());
  const baja = await db
    .prepare("SELECT MAX(fecha) AS fecha FROM activo_eventos WHERE activo_id = ? AND tipo = 'baja'")
    .bind(a.id)
    .first<{ fecha: string | null }>();
  if (baja?.fecha && fecha < baja.fecha) fail(400, 'No puede volver antes de la fecha en que se dio de baja');
  await comprobarCuotaAlta(db, orgDe(c.get('user')), 'maquinas', hoy());
  await db.batch([
    exigir(db, '(SELECT version FROM activos WHERE id = ?) = ?', a.id, a.version),
    db.prepare("UPDATE activos SET estado = 'servicio', version = version + 1 WHERE id = ?").bind(a.id),
    sentenciaEvento(c, a.id, { tipo: 'reactivacion', fecha, antes: '', despues: a.ubicacion, motivo }),
    auditar(c, { accion: 'activo.reactivacion', objeto: `activo:${a.id}`, detalle: a.codigo, motivo }),
  ]);
  return reply<'postActivosByIdReactivar'>(c, { ok: true });
});
