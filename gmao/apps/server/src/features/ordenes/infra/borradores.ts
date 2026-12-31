import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { type OpBody, type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { param } from '../../../shared/http.ts';
import { buscarActivo } from '../../activos/infra/d1-repo.ts';
import { type Borrador, leerBorrador } from '../domain/borrador.ts';

/**
 * Avisos a medias: los ve solo quien los escribe, no avisan a nadie y se borran al enviarlos (ADR 0098). Se monta en
 * /api/ordenes/borradores.
 */
export const borradores = new Hono<AppEnv>();

const MAXIMO = 20;
/** Los días que se guarda uno que nadie toca. */
const DIAS = 90;

type Fila = OpResponse<'getOrdenesBorradores'>[number];

const leer = async (c: Context<AppEnv>, b: OpBody<'postOrdenesBorradores'>): Promise<Borrador> => {
  const x = leerBorrador(b);
  if (x.activo_id) await buscarActivo(c.env.DB, x.activo_id, c.get('user'));
  return x;
};

/** El borrador del que sale una orden, que se quita al enviarla. */
export const sentenciaQuitarBorrador = (db: D1Database, usuario: number, id: number) =>
  db.prepare('DELETE FROM aviso_borradores WHERE id = ? AND usuario_id = ?').bind(id, usuario);

borradores.get('/', async (c) => {
  requirePermiso(c, 'ordenes.avisar');
  const u = c.get('user');
  // Si ya no puede ver esa máquina, el borrador sale sin ella.
  const { results } = await c.env.DB.prepare(
    `SELECT x.id, a.id AS activo_id, a.codigo || ' · ' || a.nombre AS activo, x.cambiado, x.escrito
     FROM aviso_borradores x LEFT JOIN activos a ON a.id = x.activo_id AND ${filtroActivos(u)}
     WHERE x.usuario_id = ? AND x.organizacion_id = ? AND x.cambiado > datetime('now', '-${DIAS} days')
     ORDER BY x.cambiado DESC, x.id DESC`,
  )
    .bind(u.id, orgDe(u))
    .all<{ id: number; activo_id: number | null; activo: string | null; cambiado: string; escrito: string }>();
  return reply<'getOrdenesBorradores'>(
    c,
    results.map(({ id, activo, cambiado, activo_id, escrito }) => ({
      ...{ id, activo, cambiado },
      datos: { ...(JSON.parse(escrito) as Fila['datos']), activo_id },
    })),
  );
});

borradores.post('/', async (c) => {
  requirePermiso(c, 'ordenes.avisar');
  const u = c.get('user');
  const db = c.env.DB;
  const x = await leer(c, await readOpBody<'postOrdenesBorradores'>(c));
  await db
    .prepare(`DELETE FROM aviso_borradores WHERE usuario_id = ? AND cambiado <= datetime('now', '-${DIAS} days')`)
    .bind(u.id)
    .run();
  const nuevo = await db
    .prepare(
      `INSERT INTO aviso_borradores (organizacion_id, usuario_id, activo_id, escrito)
       SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM aviso_borradores WHERE usuario_id = ?2) < ${MAXIMO}
       RETURNING id`,
    )
    .bind(orgDe(u), u.id, x.activo_id, JSON.stringify(x.datos))
    .first<{ id: number }>();
  if (!nuevo) fail(409, `Ya tienes ${MAXIMO} avisos a medias: envía o borra alguno`);
  return reply<'postOrdenesBorradores'>(c, { id: nuevo.id }, 201);
});

borradores.put('/:borrador', async (c) => {
  requirePermiso(c, 'ordenes.avisar');
  const u = c.get('user');
  const id = param(c, 'borrador');
  await mio(c, id);
  const x = await leer(c, await readOpBody<'putOrdenesBorradoresByBorrador'>(c));
  await c.env.DB.prepare(
    "UPDATE aviso_borradores SET activo_id = ?, escrito = ?, cambiado = datetime('now') WHERE id = ? AND usuario_id = ?",
  )
    .bind(x.activo_id, JSON.stringify(x.datos), id, u.id)
    .run();
  return reply<'putOrdenesBorradoresByBorrador'>(c, { ok: true });
});

borradores.delete('/:borrador', async (c) => {
  requirePermiso(c, 'ordenes.avisar');
  const id = param(c, 'borrador');
  await mio(c, id);
  await sentenciaQuitarBorrador(c.env.DB, c.get('user').id, id).run();
  return reply<'deleteOrdenesBorradoresByBorrador'>(c, { ok: true });
});

async function mio(c: Context<AppEnv>, id: number): Promise<void> {
  const u = c.get('user');
  const hay = await c.env.DB.prepare(
    'SELECT 1 FROM aviso_borradores WHERE id = ? AND usuario_id = ? AND organizacion_id = ?',
  )
    .bind(id, u.id, orgDe(u))
    .first();
  if (!hay) fail(404, 'Ese aviso a medias no existe: puede que ya se haya enviado');
}
