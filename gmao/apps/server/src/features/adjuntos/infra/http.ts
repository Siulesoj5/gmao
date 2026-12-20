import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { oneOf, param } from '../../../shared/http.ts';
import { ENTIDADES, type Entidad, leerArchivo, nombreLimpio } from '../domain/archivo.ts';

/** Fotos y documentos de órdenes y máquinas. Se monta en /api/adjuntos. */
export const adjuntos = new Hono<AppEnv>();

/** ¿Puede esta persona ver (y, si `subir`, añadir) los adjuntos de esa orden o máquina? */
async function comprobarAcceso(c: Context<AppEnv>, entidad: Entidad, id: number, subir: boolean): Promise<void> {
  const u = c.get('user');
  const db = c.env.DB;
  if (entidad === 'activo') {
    requirePermiso(c, subir ? 'activos.editar' : 'activos.ver');
    if (
      !(await db
        .prepare(`SELECT 1 FROM activos a WHERE a.id = ? AND ${filtroActivos(u)}`)
        .bind(id)
        .first())
    )
      fail(404, 'Esa máquina no existe');
    return;
  }
  const o = await db
    .prepare(
      `SELECT o.solicitante_id, o.asignado_id FROM ordenes o JOIN activos a ON a.id = o.activo_id
       WHERE o.id = ? AND ${filtroActivos(u)}`,
    )
    .bind(id)
    .first<{ solicitante_id: number | null; asignado_id: number | null }>();
  if (!o) fail(404, 'Esa orden no existe');
  const ve =
    tiene(u, 'ordenes.ver_todas') ||
    o.solicitante_id === u.id ||
    o.asignado_id === u.id ||
    Boolean(
      await db.prepare('SELECT 1 FROM orden_ayudantes WHERE orden_id = ? AND usuario_id = ?').bind(id, u.id).first(),
    );
  if (!ve) fail(404, 'Esa orden no existe');
  // Fotos de la avería: quien avisa, quien trabaja en ella y quien planifica. Solo consulta, no.
  if (subir && !tiene(u, 'ordenes.avisar')) fail(403, 'No tienes permiso para esto');
}

adjuntos.get('/', async (c) => {
  const entidad = oneOf(c.req.query('entidad'), ENTIDADES, 'Entidad');
  const id = Number(c.req.query('id')) || fail(400, 'Falta el id');
  await comprobarAcceso(c, entidad, id, false);
  const { results } = await c.env.DB.prepare(
    `SELECT a.id, a.nombre, a.tipo, a.tamano, u.nombre AS subido_por, a.subido_por AS subido_por_id, a.creado
     FROM adjuntos a LEFT JOIN usuarios u ON u.id = a.subido_por
     WHERE a.entidad = ? AND a.entidad_id = ? ORDER BY a.id`,
  )
    .bind(entidad, id)
    .all<{
      id: number;
      nombre: string;
      tipo: string;
      tamano: number;
      subido_por: string | null;
      subido_por_id: number | null;
      creado: string;
    }>();
  return reply<'getAdjuntos'>(c, results);
});

adjuntos.post('/', async (c) => {
  const b = await readOpBody<'postAdjuntos'>(c);
  const entidad = oneOf(b.entidad, ENTIDADES, 'Entidad');
  const id = Number(b.entidad_id) || fail(400, 'Falta el id');
  await comprobarAcceso(c, entidad, id, true);
  const { tipo, datos } = leerArchivo(b.tipo, b.datos);
  const db = c.env.DB;
  const n = await db
    .prepare('SELECT COUNT(*) AS n FROM adjuntos WHERE entidad = ? AND entidad_id = ?')
    .bind(entidad, id)
    .first<{ n: number }>();
  if ((n?.n ?? 0) >= 30) fail(409, 'Como mucho, 30 archivos por orden o máquina');
  const fila = await db
    .prepare(
      `INSERT INTO adjuntos (entidad, entidad_id, nombre, tipo, tamano, datos, subido_por)
       VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    )
    .bind(entidad, id, nombreLimpio(b.nombre), tipo, datos.length, datos, c.get('user').id)
    .first<{ id: number }>();
  return reply<'postAdjuntos'>(c, { id: fila!.id }, 201);
});

/** El archivo en sí. Se sirve con su tipo, para verlo en el navegador, y nunca como página. */
adjuntos.get('/:id', async (c) => {
  const a = await c.env.DB.prepare('SELECT entidad, entidad_id, nombre, tipo, datos FROM adjuntos WHERE id = ?')
    .bind(param(c))
    .first<{
      entidad: Entidad;
      entidad_id: number;
      nombre: string;
      tipo: string;
      datos: ArrayBuffer | number[] | Uint8Array;
    }>();
  if (!a) fail(404, 'Ese archivo no existe');
  await comprobarAcceso(c, a.entidad, a.entidad_id, false);
  // D1 devuelve los BLOB como lista de bytes; se copian a un ArrayBuffer propio para la respuesta.
  const datos = Uint8Array.from(a.datos instanceof ArrayBuffer ? new Uint8Array(a.datos) : a.datos).buffer;
  return new Response(datos, {
    headers: {
      'content-type': a.tipo,
      'content-disposition': `inline; filename*=UTF-8''${encodeURIComponent(a.nombre)}`,
      'cache-control': 'private, max-age=3600',
      'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      'x-content-type-options': 'nosniff',
    },
  });
});

adjuntos.delete('/:id', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const a = await db
    .prepare('SELECT entidad, entidad_id, subido_por FROM adjuntos WHERE id = ?')
    .bind(param(c))
    .first<{ entidad: Entidad; entidad_id: number; subido_por: number | null }>();
  if (!a) fail(404, 'Ese archivo no existe');
  await comprobarAcceso(c, a.entidad, a.entidad_id, false);
  const gestiona = a.entidad === 'activo' ? tiene(u, 'activos.editar') : tiene(u, 'ordenes.planificar');
  if (a.subido_por !== u.id && !gestiona) fail(403, 'Solo borras lo que has subido tú');
  await db.prepare('DELETE FROM adjuntos WHERE id = ?').bind(param(c)).run();
  return reply<'deleteAdjuntosById'>(c, { ok: true });
});
