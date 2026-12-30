import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, optionalId, optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { avisoStockBajo } from './avisos.ts';
import { estadoRepuesto } from './stock.ts';

/**
 * Recuento de un almacén: se cuenta lo que hay, se compara con lo que decía el programa en ese momento y, al cerrarlo,
 * las diferencias pasan a movimientos. Se monta en /api/almacen.
 */
export const recuentos = new Hono<AppEnv>();

const COLUMNAS = `x.id, x.nombre, x.almacen_id, al.nombre AS almacen, x.estado, x.justificacion, x.creado,
  p.nombre AS creado_por, x.cerrado, q.nombre AS cerrado_por,
  (SELECT COUNT(*) FROM recuento_lineas l WHERE l.recuento_id = x.id) AS total,
  (SELECT COUNT(l.contada) FROM recuento_lineas l WHERE l.recuento_id = x.id) AS contadas,
  (SELECT COUNT(*) FROM recuento_lineas l WHERE l.recuento_id = x.id AND l.contada <> l.habia) AS diferencias`;
const DESDE = `recuentos x JOIN almacenes al ON al.id = x.almacen_id LEFT JOIN usuarios p ON p.id = x.creado_por
  LEFT JOIN usuarios q ON q.id = x.cerrado_por`;
type Recuento = OpResponse<'getAlmacenRecuentos'>[number];

async function buscar(c: Context<AppEnv>, abierto = false): Promise<Recuento> {
  const r =
    (await c.env.DB.prepare(`SELECT ${COLUMNAS} FROM ${DESDE} WHERE x.id = ? AND al.organizacion_id = ?`)
      .bind(param(c), orgDe(c.get('user')))
      .first<Recuento>()) ?? fail(404, 'Ese recuento no existe');
  if (abierto && r.estado !== 'abierto') fail(409, 'Ese recuento ya está cerrado');
  return r;
}
const sigueAbierto = (db: D1Database, id: number) =>
  exigir(db, "(SELECT estado FROM recuentos WHERE id = ?) = 'abierto'", id);

recuentos.get('/recuentos', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT ${COLUMNAS} FROM ${DESDE} WHERE al.organizacion_id = ? ORDER BY x.estado, x.id DESC LIMIT 200`,
  )
    .bind(orgDe(c.get('user')))
    .all<Recuento>();
  return reply<'getAlmacenRecuentos'>(c, results);
});

recuentos.post('/recuentos', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const b = await readOpBody<'postAlmacenRecuentos'>(c);
  const almacen = optionalId(b.almacen_id, 'Almacén') ?? fail(400, 'Elige el almacén');
  const nombre = text(b.nombre, 'el nombre', 100);
  const existe = await db
    .prepare('SELECT 1 FROM almacenes WHERE id = ? AND organizacion_id = ? AND activo = 1')
    .bind(almacen, orgDe(c.get('user')))
    .first();
  if (!existe) fail(400, 'Ese almacén no existe o está dado de baja');
  const libre = "NOT EXISTS (SELECT 1 FROM recuentos WHERE almacen_id = ? AND estado = 'abierto')";
  if (!(await db.prepare(`SELECT 1 WHERE ${libre}`).bind(almacen).first()))
    fail(409, 'Ya hay un recuento abierto de ese almacén');
  const r = await db.batch<{ id: number }>([
    exigir(db, libre, almacen),
    db
      .prepare('INSERT INTO recuentos (almacen_id, nombre, creado_por) VALUES (?, ?, ?) RETURNING id')
      .bind(almacen, nombre, c.get('user').id),
    db
      .prepare(
        `INSERT INTO recuento_lineas (recuento_id, repuesto_id, prevista)
         SELECT (SELECT MAX(id) FROM recuentos), repuesto_id, cantidad FROM existencias
         WHERE almacen_id = ? AND cantidad <> 0`,
      )
      .bind(almacen),
  ]);
  return reply<'postAlmacenRecuentos'>(c, { id: r[1]!.results[0]!.id }, 201);
});

recuentos.get('/recuentos/:id', async (c) => {
  const r = await buscar(c);
  type Linea = OpResponse<'getAlmacenRecuentosById'>['lineas'][number];
  // Lo que dice el programa no se enseña hasta haber contado: así se cuenta de verdad.
  const { results } = await c.env.DB.prepare(
    `SELECT l.repuesto_id, r.codigo, r.descripcion, r.unidad, COALESCE(e.hueco, '') AS hueco, l.habia, l.contada,
       l.anterior, round(l.contada - l.habia, 4) AS diferencia, u.nombre AS contada_por, l.contada_en
     FROM recuento_lineas l JOIN repuestos r ON r.id = l.repuesto_id
       LEFT JOIN existencias e ON e.repuesto_id = l.repuesto_id AND e.almacen_id = ?
       LEFT JOIN usuarios u ON u.id = l.contada_por
     WHERE l.recuento_id = ? ORDER BY hueco, r.codigo`,
  )
    .bind(r.almacen_id, r.id)
    .all<Linea>();
  return reply<'getAlmacenRecuentosById'>(c, { ...r, lineas: results });
});

/** Apunta lo contado. Sirve también para algo que no se esperaba en ese almacén, y para contarlo otra vez. */
recuentos.put('/recuentos/:id/repuestos/:repuesto', async (c) => {
  requirePermiso(c, 'almacen.consumir');
  const db = c.env.DB;
  const u = c.get('user');
  const r = await buscar(c, true);
  const b = await readOpBody<'putAlmacenRecuentosByIdRepuestosByRepuesto'>(c);
  const contada = optionalNumber(b.contada, 'Cantidad contada', 0, 1_000_000) ?? fail(400, 'Falta la cantidad contada');
  const rep = await estadoRepuesto(db, param(c, 'repuesto'), r.almacen_id, orgDe(u));
  await db.batch([
    sigueAbierto(db, r.id),
    db
      .prepare(
        `INSERT INTO recuento_lineas (recuento_id, repuesto_id, prevista, habia, contada, contada_por, contada_en)
         SELECT ?1, ?2, x.n, x.n, ?3, ?4, ?5
         FROM (SELECT COALESCE((SELECT cantidad FROM existencias WHERE repuesto_id = ?2 AND almacen_id = ?6), 0) AS n) x
         WHERE true
         ON CONFLICT (recuento_id, repuesto_id) DO UPDATE SET anterior = contada, habia = excluded.habia,
           contada = excluded.contada, contada_por = excluded.contada_por, contada_en = excluded.contada_en`,
      )
      .bind(r.id, rep.id, contada, u.id, nowStamp(), r.almacen_id),
  ]);
  return reply<'putAlmacenRecuentosByIdRepuestosByRepuesto'>(c, { ok: true });
});

/** Cierra el recuento y ajusta las existencias en lo que no coincidía. Lo que se movió después de contar no se pierde. */
recuentos.post('/recuentos/:id/cerrar', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const r = await buscar(c, true);
  const b = await readOpBody<'postAlmacenRecuentosByIdCerrar'>(c);
  const justificacion = optionalText(b.justificacion, 500);
  const faltan = r.total - r.contadas;
  if (faltan && !justificacion)
    fail(
      400,
      `${faltan === 1 ? 'Falta 1 repuesto' : `Faltan ${faltan} repuestos`} por contar: explica por qué se cierra`,
    );
  const lineas = `FROM recuento_lineas l WHERE l.recuento_id = ?1 AND l.contada <> l.habia`;
  const { results: cambian } = await db
    .prepare(
      `SELECT l.repuesto_id, COALESCE((SELECT cantidad FROM existencias WHERE repuesto_id = l.repuesto_id
         AND almacen_id = ?2), 0) + l.contada - l.habia AS queda,
         (SELECT codigo FROM repuestos WHERE id = l.repuesto_id) AS codigo,
         (SELECT COALESCE(SUM(cantidad), 0) FROM movimientos WHERE repuesto_id = l.repuesto_id AND almacen_id = ?2
           AND lote_id IS NOT NULL) AS en_lotes ${lineas}`,
    )
    .bind(r.id, r.almacen_id)
    .all<{ repuesto_id: number; queda: number; codigo: string; en_lotes: number }>();
  if (cambian.some((x) => x.queda < -0.0001))
    fail(409, 'Después de contar ha salido más de lo que se contó de algún repuesto: vuelve a contarlo');
  // Lo que falta es de algún lote, y aquí no se sabe de cuál.
  const lote = cambian.find((x) => x.queda < x.en_lotes - 0.0001);
  if (lote) fail(409, `Falta algún lote de ${lote.codigo}: ajústalo en su ficha y vuelve a contarlo`);
  await db.batch([
    sigueAbierto(db, r.id),
    // Si alguien vuelve a contar algo mientras se cierra, se empieza de nuevo.
    exigir(db, '(SELECT COUNT(contada) FROM recuento_lineas WHERE recuento_id = ?) = ?', r.id, r.contadas),
    db
      .prepare(
        `INSERT INTO movimientos (repuesto_id, almacen_id, tipo, cantidad, precio, usuario_id, comentario, recuento_id)
         SELECT l.repuesto_id, ?2, 'ajuste', round(l.contada - l.habia, 4),
           (SELECT precio FROM repuestos WHERE id = l.repuesto_id), ?3, ?4, ?1 ${lineas}`,
      )
      .bind(r.id, r.almacen_id, u.id, r.nombre),
    db
      .prepare(
        `INSERT INTO existencias (repuesto_id, almacen_id, cantidad)
         SELECT l.repuesto_id, ?2, round(l.contada - l.habia, 4) ${lineas}
         ON CONFLICT (repuesto_id, almacen_id) DO UPDATE SET cantidad = round(cantidad + excluded.cantidad, 4)`,
      )
      .bind(r.id, r.almacen_id),
    exigir(db, 'NOT EXISTS (SELECT 1 FROM existencias WHERE almacen_id = ? AND cantidad < 0)', r.almacen_id),
    db
      .prepare("UPDATE recuentos SET estado = 'cerrado', justificacion = ?, cerrado_por = ?, cerrado = ? WHERE id = ?")
      .bind(justificacion, u.id, nowStamp(), r.id),
  ]);
  for (const x of cambian) await avisoStockBajo(db, x.repuesto_id, orgDe(u));
  return reply<'postAlmacenRecuentosByIdCerrar'>(c, { ajustes: cambian.length });
});
