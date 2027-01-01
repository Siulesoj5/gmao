import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { ApiException, fail } from '../../../shared/errors.ts';
import { nowStamp, optionalId, optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { leerFilas, numeroCelda } from '../../importar/domain/filas.ts';
import { avisoStockBajo } from './avisos.ts';
import { dejaSinReservas, estadoRepuesto } from './stock.ts';

/**
 * Recuento de un almacén: se cuenta lo que hay, se compara con lo que decía el programa en ese momento y, al cerrarlo,
 * las diferencias pasan a movimientos. Se monta en /api/almacen.
 */
export const recuentos = new Hono<AppEnv>();

const COLUMNAS = `x.id, x.nombre, x.almacen_id, al.nombre AS almacen, x.zona, x.estado, x.justificacion, x.creado,
  p.nombre AS creado_por, x.cerrado, q.nombre AS cerrado_por,
  (SELECT COUNT(*) FROM recuento_lineas l WHERE l.recuento_id = x.id) AS total,
  (SELECT COUNT(l.contada) FROM recuento_lineas l WHERE l.recuento_id = x.id) AS contadas,
  (SELECT COUNT(*) FROM recuento_lineas l WHERE l.recuento_id = x.id AND l.contada <> l.habia) AS diferencias`;
const DESDE = `recuentos x JOIN almacenes al ON al.id = x.almacen_id LEFT JOIN usuarios p ON p.id = x.creado_por
  LEFT JOIN usuarios q ON q.id = x.cerrado_por`;
type Recuento = OpResponse<'getAlmacenRecuentos'>[number];

/** El inventario del que forma parte, si es una de sus jornadas. */
type ConInventario = Recuento & { inventario_id: number | null; inventario: string | null; tolerancia: number | null };

async function buscar(c: Context<AppEnv>, abierto = false): Promise<ConInventario> {
  const r =
    (await c.env.DB.prepare(
      `SELECT ${COLUMNAS}, i.id AS inventario_id, i.nombre AS inventario, i.tolerancia FROM ${DESDE}
         LEFT JOIN almacen_jornadas j ON j.recuento_id = x.id LEFT JOIN almacen_inventarios i ON i.id = j.inventario_id
       WHERE x.id = ? AND al.organizacion_id = ?`,
    )
      .bind(param(c), orgDe(c.get('user')))
      .first<ConInventario>()) ?? fail(404, 'Ese recuento no existe');
  if (abierto && r.estado !== 'abierto') fail(409, 'Ese recuento ya está cerrado');
  return r;
}
/** Si una diferencia hay que explicarla antes de cerrar: por lo que vale o porque deja órdenes sin su repuesto. */
const porExplicar = (precio: string, tolerancia: string, org: string) => `CASE
  WHEN l.contada IS NULL OR l.contada = l.habia THEN ''
  WHEN l.contada < l.habia AND ${dejaSinReservas('l.repuesto_id', org, '(l.habia - l.contada)')} THEN 'reservas'
  WHEN abs(l.contada - l.habia) * ${precio} > ${tolerancia} THEN 'importe' ELSE '' END`;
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

/**
 * Abre un recuento de un almacén o de una zona suya, que son los huecos que empiezan igual. Dos a la vez solo si no
 * se pisan. Con `solo` se cuentan esos repuestos y no todos. `ademas` son sentencias del mismo lote; en ellas el recuento es el de id más alto.
 */
export async function abrirRecuento(
  c: Context<AppEnv>,
  r: { almacen: number; nombre: string; zona: string; solo?: number[] },
  ademas: D1PreparedStatement[] = [],
): Promise<number> {
  const db = c.env.DB;
  const existe = await db
    .prepare('SELECT 1 FROM almacenes WHERE id = ? AND organizacion_id = ? AND activo = 1')
    .bind(r.almacen, orgDe(c.get('user')))
    .first();
  if (!existe) fail(400, 'Ese almacén no existe o está dado de baja');
  const libre = `NOT EXISTS (SELECT 1 FROM recuentos WHERE almacen_id = ?1 AND estado = 'abierto'
    AND (substr(zona, 1, length(?2)) = ?2 OR substr(?2, 1, length(zona)) = zona))`;
  if (!(await db.prepare(`SELECT 1 WHERE ${libre}`).bind(r.almacen, r.zona).first()))
    fail(409, r.zona ? 'Ya hay un recuento abierto que incluye esa zona' : 'Ya hay un recuento abierto de ese almacén');
  const hecho = await db.batch<{ id: number }>([
    exigir(db, libre, r.almacen, r.zona),
    db
      .prepare('INSERT INTO recuentos (almacen_id, nombre, zona, creado_por) VALUES (?, ?, ?, ?) RETURNING id')
      .bind(r.almacen, r.nombre, r.zona, c.get('user').id),
    db
      .prepare(
        `INSERT INTO recuento_lineas (recuento_id, repuesto_id, prevista)
         SELECT (SELECT MAX(id) FROM recuentos), repuesto_id, cantidad FROM existencias
         WHERE almacen_id = ?1 AND cantidad <> 0 AND substr(upper(hueco), 1, length(?2)) = ?2
           AND (?3 IS NULL OR repuesto_id IN (SELECT value FROM json_each(?3)))`,
      )
      .bind(r.almacen, r.zona, r.solo ? JSON.stringify(r.solo) : null),
    ...ademas,
  ]);
  return hecho[1]!.results[0]!.id;
}

recuentos.post('/recuentos', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const b = await readOpBody<'postAlmacenRecuentos'>(c);
  const almacen = optionalId(b.almacen_id, 'Almacén') ?? fail(400, 'Elige el almacén');
  const nombre = text(b.nombre, 'el nombre', 100);
  return reply<'postAlmacenRecuentos'>(c, { id: await abrirRecuento(c, { almacen, nombre, zona: '' }) }, 201);
});

recuentos.get('/recuentos/:id', async (c) => {
  const r = await buscar(c);
  type Linea = OpResponse<'getAlmacenRecuentosById'>['lineas'][number];
  // Lo que dice el programa no se enseña hasta haber contado: así se cuenta de verdad.
  const { results } = await c.env.DB.prepare(
    `SELECT l.repuesto_id, r.codigo, r.descripcion, r.unidad, COALESCE(e.hueco, '') AS hueco, l.habia, l.contada,
       l.anterior, round(l.contada - l.habia, 4) AS diferencia, round((l.contada - l.habia) * r.precio, 2) AS importe,
       l.motivo, CASE WHEN ?3 <> 'abierto' THEN '' ELSE ${porExplicar('r.precio', '?4', '?5')} END AS por_explicar,
       u.nombre AS contada_por, l.contada_en
     FROM recuento_lineas l JOIN repuestos r ON r.id = l.repuesto_id
       LEFT JOIN existencias e ON e.repuesto_id = l.repuesto_id AND e.almacen_id = ?1
       LEFT JOIN usuarios u ON u.id = l.contada_por
     WHERE l.recuento_id = ?2 ORDER BY hueco, r.codigo`,
  )
    .bind(r.almacen_id, r.id, r.estado, r.tolerancia, orgDe(c.get('user')))
    .all<Linea>();
  return reply<'getAlmacenRecuentosById'>(c, { ...r, lineas: results });
});

/** Un repuesto no se cuenta a la vez en dos zonas. */
const enOtro = async (db: D1Database, r: Recuento, repuestos: number[]) => {
  const otro = await db
    .prepare(
      `SELECT x.nombre, rp.codigo FROM recuentos x JOIN recuento_lineas l ON l.recuento_id = x.id
         JOIN repuestos rp ON rp.id = l.repuesto_id
       WHERE x.almacen_id = ? AND x.estado = 'abierto' AND x.id <> ?
         AND l.repuesto_id IN (SELECT value FROM json_each(?)) LIMIT 1`,
    )
    .bind(r.almacen_id, r.id, JSON.stringify(repuestos))
    .first<{ nombre: string; codigo: string }>();
  if (otro) fail(409, `${otro.codigo} ya está en el recuento «${otro.nombre}»: cuéntalo allí entero`);
};

/** Apunta lo contado. Sirve también para algo que no se esperaba en ese almacén, y para contarlo otra vez. */
recuentos.put('/recuentos/:id/repuestos/:repuesto', async (c) => {
  requirePermiso(c, 'almacen.consumir');
  const db = c.env.DB;
  const u = c.get('user');
  const r = await buscar(c, true);
  const b = await readOpBody<'putAlmacenRecuentosByIdRepuestosByRepuesto'>(c);
  const contada = optionalNumber(b.contada, 'Cantidad contada', 0, 1_000_000) ?? fail(400, 'Falta la cantidad contada');
  const rep = await estadoRepuesto(db, param(c, 'repuesto'), r.almacen_id, orgDe(u));
  await enOtro(db, r, [rep.id]);
  await db.batch([
    sigueAbierto(db, r.id),
    db
      .prepare(
        `INSERT INTO recuento_lineas (recuento_id, repuesto_id, prevista, habia, contada, contada_por, contada_en)
         SELECT ?1, ?2, x.n, x.n, ?3, ?4, ?5
         FROM (SELECT COALESCE((SELECT cantidad FROM existencias WHERE repuesto_id = ?2 AND almacen_id = ?6), 0) AS n) x
         WHERE true
         ON CONFLICT (recuento_id, repuesto_id) DO UPDATE SET anterior = contada, habia = excluded.habia,
           contada = excluded.contada, motivo = '', contada_por = excluded.contada_por, contada_en = excluded.contada_en`,
      )
      .bind(r.id, rep.id, contada, u.id, nowStamp(), r.almacen_id),
  ]);
  return reply<'putAlmacenRecuentosByIdRepuestosByRepuesto'>(c, { ok: true });
});

recuentos.put('/recuentos/:id/repuestos/:repuesto/motivo', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const r = await buscar(c, true);
  const motivo = text((await readOpBody<'putAlmacenRecuentosByIdRepuestosByRepuestoMotivo'>(c)).motivo, 'por qué', 300);
  const [, hecho] = await db.batch([
    sigueAbierto(db, r.id),
    db
      .prepare('UPDATE recuento_lineas SET motivo = ? WHERE recuento_id = ? AND repuesto_id = ? AND contada <> habia')
      .bind(motivo, r.id, param(c, 'repuesto')),
  ]);
  if (!hecho!.meta.changes) fail(404, 'Ese repuesto no tiene ninguna diferencia');
  return reply<'putAlmacenRecuentosByIdRepuestosByRepuestoMotivo'>(c, { ok: true });
});

/** Cuántos días atrás puede ser el papel que se pasa a la hoja. */
const DIAS_DE_PAPEL = 31;

/**
 * Lo contado, desde una hoja. Una casilla vacía es que falta por contar; un cero, que no queda nada. Si una fila está
 * mal no entra ninguna. Volver a mandar la misma hoja no cambia nada. Con `contado_el` se compara con lo que decía el
 * programa en ese momento, no al pasar la hoja.
 */
recuentos.post('/recuentos/:id/importar', async (c) => {
  requirePermiso(c, 'almacen.consumir');
  const db = c.env.DB;
  const r = await buscar(c, true);
  const b = await readOpBody<'postAlmacenRecuentosByIdImportar'>(c);
  const filas = leerFilas(b.filas);
  const ahora = nowStamp();
  const cuando = b.contado_el ? Date.parse(String(b.contado_el)) : Date.now();
  if (Number.isNaN(cuando)) fail(400, 'Cuándo se contó: no es una fecha');
  const momento = nowStamp(new Date(cuando));
  if (momento > ahora) fail(400, 'Cuándo se contó: no puede ser más adelante');
  if (cuando < Date.now() - DIAS_DE_PAPEL * 86_400_000) fail(400, 'Eso se contó hace demasiado: vuelve a contarlo');
  const codigo = (f: Record<string, unknown>) =>
    typeof f.codigo === 'string' || typeof f.codigo === 'number' ? String(f.codigo).trim() : '';
  const [catalogo, apuntado] = await db.batch<Record<string, unknown>>([
    db
      .prepare('SELECT r.id, r.codigo FROM json_each(?) f JOIN repuestos r ON r.codigo = f.value')
      .bind(JSON.stringify(filas.map(codigo))),
    db.prepare('SELECT repuesto_id, contada FROM recuento_lineas WHERE recuento_id = ?').bind(r.id),
  ]);
  const ids = new Map(
    (catalogo!.results as { id: number; codigo: string }[]).map((x) => [x.codigo.toUpperCase(), x.id]),
  );
  const antes = new Map(
    (apuntado!.results as { repuesto_id: number; contada: number | null }[]).map((x) => [x.repuesto_id, x.contada]),
  );
  const errores: OpResponse<'postAlmacenRecuentosByIdImportar'>['errores'] = [];
  const nuevas = new Map<number, number>();
  const vistos = new Set<number>();
  let [iguales, vacias] = [0, 0];
  for (const [i, f] of filas.entries()) {
    try {
      const cod = codigo(f) || fail(400, 'Falta el código');
      const id = ids.get(cod.toUpperCase()) ?? fail(400, `No hay ningún repuesto con el código «${cod}»`);
      if (vistos.has(id)) fail(400, `«${cod}» está dos veces: suma lo que hay en los dos sitios`);
      vistos.add(id);
      const contada = optionalNumber(numeroCelda(f.contada), 'Cantidad contada', 0, 1_000_000);
      if (contada === null) vacias++;
      else if (antes.get(id) === contada) iguales++;
      else nuevas.set(id, contada);
    } catch (err) {
      if (!(err instanceof ApiException)) throw err;
      errores.push({ fila: i + 2, error: err.message });
    }
  }
  if (!errores.length && nuevas.size) await enOtro(db, r, [...nuevas.keys()]);
  if (!b.validar && !errores.length && nuevas.size)
    await db.batch([
      sigueAbierto(db, r.id),
      db
        .prepare(
          `INSERT INTO recuento_lineas (recuento_id, repuesto_id, prevista, habia, contada, contada_por, contada_en)
           SELECT ?1, x.id, x.n, x.n, x.contada, ?3, ?4 FROM (
             SELECT CAST(f.key AS INTEGER) AS id, f.value AS contada, round(
               COALESCE((SELECT cantidad FROM existencias WHERE repuesto_id = CAST(f.key AS INTEGER) AND almacen_id = ?5), 0)
               - COALESCE((SELECT SUM(m.cantidad) FROM movimientos m WHERE m.repuesto_id = CAST(f.key AS INTEGER)
                   AND m.almacen_id = ?5 AND m.creado > ?4), 0), 4) AS n
             FROM json_each(?2) f) x
           WHERE true
           ON CONFLICT (recuento_id, repuesto_id) DO UPDATE SET anterior = contada, habia = excluded.habia, motivo = '',
             contada = excluded.contada, contada_por = excluded.contada_por, contada_en = excluded.contada_en`,
        )
        .bind(r.id, JSON.stringify(Object.fromEntries(nuevas)), c.get('user').id, momento, r.almacen_id),
    ]);
  return reply<'postAlmacenRecuentosByIdImportar'>(c, { contadas: nuevas.size, iguales, vacias, errores });
});

interface Cambio {
  repuesto_id: number;
  queda: number;
  codigo: string;
  en_lotes: number;
  motivo: string;
  por_explicar: '' | 'importe' | 'reservas';
}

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
           AND lote_id IS NOT NULL) AS en_lotes, l.motivo,
         ${porExplicar('(SELECT precio FROM repuestos WHERE id = l.repuesto_id)', '?3', '?4')} AS por_explicar ${lineas}`,
    )
    .bind(r.id, r.almacen_id, r.tolerancia, orgDe(u))
    .all<Cambio>();
  if (cambian.some((x) => x.queda < -0.0001))
    fail(409, 'Después de contar ha salido más de lo que se contó de algún repuesto: vuelve a contarlo');
  // Lo que falta es de algún lote, y aquí no se sabe de cuál.
  const lote = cambian.find((x) => x.queda < x.en_lotes - 0.0001);
  if (lote) fail(409, `Falta algún lote de ${lote.codigo}: ajústalo en su ficha y vuelve a contarlo`);
  const raro = cambian.find((x) => x.por_explicar && !x.motivo);
  if (raro)
    fail(
      409,
      raro.por_explicar === 'reservas'
        ? `Falta ${raro.codigo}, y hay órdenes que lo tienen reservado: cuéntalo otra vez o explica qué ha pasado`
        : `La diferencia de ${raro.codigo} es grande: cuéntalo otra vez o explica qué ha pasado`,
    );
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
