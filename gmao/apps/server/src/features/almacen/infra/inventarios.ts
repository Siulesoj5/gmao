import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { isoDate, nowStamp, optionalId, optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { finDelDia } from '../../calendario/domain/calendario.ts';
import { calendarioDe } from '../../calendario/infra/http.ts';
import { comprobarPersona } from '../../mejora/infra/http.ts';
import type { Notificacion } from '../../notificaciones/infra/notificar.ts';
import { diaEn } from '../../plan/domain/semana.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import { porDueno } from '../domain/inventario.ts';
import { abrirRecuento } from './recuentos.ts';

/**
 * Inventarios del almacén en varios días (ADR 0107): cada jornada es un recuento de un almacén o de una zona suya, y al
 * cerrarlo queda guardado lo que había al corte. Se monta en /api/almacen.
 */
export const inventarios = new Hono<AppEnv>();

type Ficha = OpResponse<'getAlmacenInventariosById'>;
type Cabecera = OpResponse<'getAlmacenInventarios'>[number];
type Jornada = Ficha['jornadas'][number];

const CABECERA = `SELECT x.id, x.nombre, x.desde, x.hasta, x.corte, x.tolerancia, x.estado, x.copia_de, x.motivo, x.creado,
    p.nombre AS creado_por, x.cerrado, q.nombre AS cerrado_por,
    (SELECT COUNT(*) FROM almacen_jornadas j WHERE j.inventario_id = x.id) AS jornadas_total,
    (SELECT COUNT(*) FROM almacen_jornadas j JOIN recuentos r ON r.id = j.recuento_id
      WHERE j.inventario_id = x.id AND r.estado = 'cerrado') AS jornadas_hechas,
    (SELECT COUNT(*) FROM almacen_jornadas j JOIN recuento_lineas l ON l.recuento_id = j.recuento_id
      WHERE j.inventario_id = x.id) AS total,
    (SELECT COUNT(l.contada) FROM almacen_jornadas j JOIN recuento_lineas l ON l.recuento_id = j.recuento_id
      WHERE j.inventario_id = x.id) AS contadas
  FROM almacen_inventarios x LEFT JOIN usuarios p ON p.id = x.creado_por LEFT JOIN usuarios q ON q.id = x.cerrado_por`;

export const zonaDe = async (db: D1Database, org: number) => (await calendarioDe(db, org))?.zona ?? 'Europe/Madrid';
const diaEs = (dia: string) => dia.split('-').reverse().join('/');

async function buscar(c: Context<AppEnv>, abierto = false): Promise<Cabecera & { copia_de: number | null }> {
  const x =
    (await c.env.DB.prepare(`${CABECERA} WHERE x.id = ? AND x.organizacion_id = ?`)
      .bind(param(c), orgDe(c.get('user')))
      .first<Cabecera & { copia_de: number | null }>()) ?? fail(404, 'Ese inventario no existe');
  if (abierto && x.estado !== 'abierto') fail(409, 'Ese inventario ya está cerrado');
  return x;
}
const sigueAbierto = (db: D1Database, id: number) =>
  exigir(db, "(SELECT estado FROM almacen_inventarios WHERE id = ?) = 'abierto'", id);
const apuntar = (c: Context<AppEnv>, id: number, detalle: string, motivo = '') =>
  auditar(c, {
    ...{ organizacion_id: orgDe(c.get('user')), accion: 'almacen.inventario', modulo: 'almacen' },
    ...{ objeto: `almacen_inventario:${id}`, detalle, motivo },
  });

/**
 * Lo que decía el programa al corte (?2) en los almacenes de un inventario (?1): lo que hay ahora, sin lo que se movió
 * después ni los ajustes del propio inventario.
 */
const LIBRO = `SELECT e.almacen_id, e.repuesto_id, round(e.cantidad - COALESCE((
      SELECT SUM(m.cantidad) FROM movimientos m WHERE m.repuesto_id = e.repuesto_id AND m.almacen_id = e.almacen_id
        AND (m.creado > ?2 OR EXISTS (SELECT 1 FROM almacen_jornadas k WHERE k.recuento_id = m.recuento_id
          AND k.inventario_id = ?1))), 0), 4) AS libro
    FROM existencias e WHERE e.almacen_id IN (SELECT almacen_id FROM almacen_jornadas WHERE inventario_id = ?1)`;
/** Cuánto se encontró de más o de menos, o nulo si no se contó. */
const DIFERENCIA = (x: string) => `(SELECT round(SUM(l.contada - l.habia), 4) FROM almacen_jornadas j
  JOIN recuentos r ON r.id = j.recuento_id JOIN recuento_lineas l ON l.recuento_id = j.recuento_id
    AND l.repuesto_id = ${x}.repuesto_id
  WHERE j.inventario_id = ?1 AND j.almacen_id = ${x}.almacen_id AND r.estado = 'cerrado' AND l.contada IS NOT NULL)`;

/** Guarda lo que había al corte. El precio es el de la primera vez; la cantidad se rehace por si se corrigió algo. */
const guardarCorte = (db: D1Database, id: number, fin: string) =>
  db
    .prepare(
      `INSERT INTO almacen_inventario_lineas (inventario_id, almacen_id, repuesto_id, libro, precio)
       SELECT ?1, y.almacen_id, y.repuesto_id, y.libro, rp.precio FROM (${LIBRO}) y JOIN repuestos rp ON rp.id = y.repuesto_id
       WHERE true ON CONFLICT (inventario_id, almacen_id, repuesto_id) DO UPDATE SET libro = excluded.libro`,
    )
    .bind(id, fin);

/** Las fechas y el margen de un inventario. */
function leer(b: Record<string, unknown>) {
  const nombre = text(b.nombre, 'el nombre', 90);
  const desde = isoDate(b.desde) ?? fail(400, 'Falta qué día empieza');
  const hasta = isoDate(b.hasta) ?? fail(400, 'Falta qué día acaba');
  if (hasta < desde) fail(400, 'Acaba antes de empezar');
  const corte = isoDate(b.corte) ?? fail(400, 'Falta a qué día se hace el inventario');
  return { nombre, desde, hasta, corte, tolerancia: optionalNumber(b.tolerancia, 'Diferencia', 0, 1_000_000) };
}

inventarios.get('/inventarios', async (c) => {
  const { results } = await c.env.DB.prepare(
    `${CABECERA} WHERE x.organizacion_id = ? ORDER BY x.estado, x.desde DESC LIMIT 100`,
  )
    .bind(orgDe(c.get('user')))
    .all<Cabecera>();
  return reply<'getAlmacenInventarios'>(c, results);
});

inventarios.post('/inventarios', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const b = await readOpBody<'postAlmacenInventarios'>(c);
  const x = leer(b);
  const copia = optionalId(b.copia_de, 'Inventario que se copia');
  const original = copia
    ? ((await db
        .prepare('SELECT desde FROM almacen_inventarios WHERE id = ? AND organizacion_id = ?')
        .bind(copia, org)
        .first<{ desde: string }>()) ?? fail(400, 'El inventario que se copia no existe'))
    : null;
  const r = await db.batch<{ id: number }>([
    db
      .prepare(
        `INSERT INTO almacen_inventarios (organizacion_id, nombre, desde, hasta, corte, tolerancia, copia_de, creado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(org, x.nombre, x.desde, x.hasta, x.corte, x.tolerancia, copia, c.get('user').id),
    // Se copia qué se cuenta, cuándo y quién, pero nada de lo contado. Ningún día queda fuera de las fechas nuevas.
    ...(original
      ? [
          db
            .prepare(
              `INSERT INTO almacen_jornadas (inventario_id, almacen_id, zona, dia, responsable_id)
               SELECT (SELECT MAX(id) FROM almacen_inventarios), j.almacen_id, j.zona,
                 min(?3, date(?2, '+' || CAST(julianday(j.dia) - julianday(?4) AS INTEGER) || ' days')),
                 (SELECT u.id FROM usuarios u WHERE u.id = j.responsable_id AND u.activo = 1)
               FROM almacen_jornadas j JOIN almacenes al ON al.id = j.almacen_id
               WHERE j.inventario_id = ?1 AND al.activo = 1`,
            )
            .bind(copia, x.desde, x.hasta, original.desde),
        ]
      : []),
  ]);
  const id = r[0]!.results[0]!.id;
  await apuntar(c, id, `Preparado «${x.nombre}», con corte el ${diaEs(x.corte)}`);
  return reply<'postAlmacenInventarios'>(c, { id }, 201);
});

inventarios.get('/inventarios/:id', async (c) => {
  const x = await buscar(c);
  const db = c.env.DB;
  const zona = await zonaDe(db, orgDe(c.get('user')));
  const ahora = nowStamp();
  const fin = finDelDia(zona, x.corte);
  const hoy = diaEn(zona, ahora);
  const [jornadas, faltan] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT j.id, j.almacen_id, al.nombre AS almacen, j.zona, j.dia, j.responsable_id, u.nombre AS responsable,
           j.recuento_id, CASE r.estado WHEN 'cerrado' THEN 'hecha' WHEN 'abierto' THEN 'contando' ELSE 'sin_empezar' END
             AS estado,
           COUNT(l.repuesto_id) AS total, COUNT(l.contada) AS contadas,
           COALESCE(SUM(l.contada <> l.habia), 0) AS diferencias,
           COALESCE(round(SUM((l.contada - l.habia) * rp.precio), 2), 0) AS importe
         FROM almacen_jornadas j JOIN almacenes al ON al.id = j.almacen_id LEFT JOIN usuarios u ON u.id = j.responsable_id
         LEFT JOIN recuentos r ON r.id = j.recuento_id LEFT JOIN recuento_lineas l ON l.recuento_id = r.id
         LEFT JOIN repuestos rp ON rp.id = l.repuesto_id
         WHERE j.inventario_id = ? GROUP BY j.id ORDER BY j.dia, al.nombre, j.zona`,
      )
      .bind(x.id),
    db
      .prepare(
        x.estado === 'cerrado'
          ? 'SELECT COUNT(*) AS n FROM almacen_inventario_lineas WHERE inventario_id = ?1 AND diferencia IS NULL AND ?2 <> 0'
          : `SELECT COUNT(*) AS n FROM (${LIBRO}) y WHERE y.libro <> 0 AND ${DIFERENCIA('y')} IS NULL`,
      )
      .bind(x.id, fin),
  ]);
  const js = (jornadas!.results as unknown as Omit<Jornada, 'tarde'>[]).map((j) => ({
    ...j,
    tarde: x.estado === 'abierto' && j.estado !== 'hecha' && j.dia < hoy,
  }));
  return reply<'getAlmacenInventariosById'>(c, {
    ...x,
    se_puede_cerrar: x.estado === 'abierto' && ahora > fin && !js.some((j) => j.estado === 'contando'),
    sin_contar: (faltan!.results[0] as { n: number }).n,
    jornadas: js,
  });
});

inventarios.put('/inventarios/:id', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const x = await buscar(c, true);
  const n = leer(await readOpBody<'putAlmacenInventariosById'>(c));
  const fuera = await db
    .prepare('SELECT dia FROM almacen_jornadas WHERE inventario_id = ? AND dia NOT BETWEEN ? AND ? LIMIT 1')
    .bind(x.id, n.desde, n.hasta)
    .first<{ dia: string }>();
  if (fuera) fail(409, `Hay una jornada el ${diaEs(fuera.dia)}: cámbiala antes de día`);
  await db.batch([
    sigueAbierto(db, x.id),
    db
      .prepare(
        'UPDATE almacen_inventarios SET nombre = ?, desde = ?, hasta = ?, corte = ?, tolerancia = ? WHERE id = ?',
      )
      .bind(n.nombre, n.desde, n.hasta, n.corte, n.tolerancia, x.id),
    // Con otro corte, lo guardado del anterior no vale.
    ...(n.corte === x.corte
      ? []
      : [db.prepare('DELETE FROM almacen_inventario_lineas WHERE inventario_id = ?').bind(x.id)]),
  ]);
  await apuntar(c, x.id, `Del ${diaEs(n.desde)} al ${diaEs(n.hasta)}, con corte el ${diaEs(n.corte)}`);
  return reply<'putAlmacenInventariosById'>(c, { ok: true });
});

inventarios.delete('/inventarios/:id', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const x = await buscar(c, true);
  const sinEmpezar = 'NOT EXISTS (SELECT 1 FROM almacen_jornadas WHERE inventario_id = ? AND recuento_id IS NOT NULL)';
  if (!(await db.prepare(`SELECT 1 WHERE ${sinEmpezar}`).bind(x.id).first()))
    fail(409, 'Ya se ha empezado a contar: no se puede borrar');
  await db.batch([exigir(db, sinEmpezar, x.id), db.prepare('DELETE FROM almacen_inventarios WHERE id = ?').bind(x.id)]);
  await apuntar(c, x.id, `Borrado «${x.nombre}» sin empezar`);
  return reply<'deleteAlmacenInventariosById'>(c, { ok: true });
});

// ─── Jornadas ───

const leerDia = (v: unknown, x: Cabecera) => {
  const dia = isoDate(v) ?? fail(400, 'Falta qué día se cuenta');
  if (dia < x.desde || dia > x.hasta)
    fail(400, `El día tiene que estar entre el ${diaEs(x.desde)} y el ${diaEs(x.hasta)}`);
  return dia;
};
async function jornadaDe(c: Context<AppEnv>, inventario: number) {
  return (
    (await c.env.DB.prepare(
      `SELECT j.id, j.almacen_id, al.nombre AS almacen, j.zona, j.responsable_id, j.recuento_id
       FROM almacen_jornadas j JOIN almacenes al ON al.id = j.almacen_id WHERE j.id = ? AND j.inventario_id = ?`,
    )
      .bind(param(c, 'jornada'), inventario)
      .first<{
        id: number;
        almacen_id: number;
        almacen: string;
        zona: string;
        responsable_id: number | null;
        recuento_id: number | null;
      }>()) ?? fail(404, 'Esa jornada no existe')
  );
}
const sinRecuento = (db: D1Database, id: number) =>
  exigir(db, 'EXISTS (SELECT 1 FROM almacen_jornadas WHERE id = ? AND recuento_id IS NULL)', id);

inventarios.post('/inventarios/:id/jornadas', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const x = await buscar(c, true);
  const b = await readOpBody<'postAlmacenInventariosByIdJornadas'>(c);
  const almacen = optionalId(b.almacen_id, 'Almacén') ?? fail(400, 'Elige el almacén');
  const zona = optionalText(b.zona, 40).toUpperCase();
  const dia = leerDia(b.dia, x);
  const responsable = optionalId(b.responsable_id, 'Quién cuenta');
  await comprobarPersona(db, responsable, org);
  const existe = await db
    .prepare('SELECT 1 FROM almacenes WHERE id = ? AND organizacion_id = ? AND activo = 1')
    .bind(almacen, org)
    .first();
  if (!existe) fail(400, 'Ese almacén no existe o está dado de baja');
  // Nada se cuenta dos veces: una zona no puede estar dentro de otra.
  const libre = `NOT EXISTS (SELECT 1 FROM almacen_jornadas WHERE inventario_id = ?1 AND almacen_id = ?2
    AND (substr(zona, 1, length(?3)) = ?3 OR substr(?3, 1, length(zona)) = zona))`;
  if (!(await db.prepare(`SELECT 1 WHERE ${libre}`).bind(x.id, almacen, zona).first()))
    fail(409, 'Esa parte del almacén ya está en otra jornada');
  const r = await db.batch<{ id: number }>([
    sigueAbierto(db, x.id),
    exigir(db, libre, x.id, almacen, zona),
    db
      .prepare(
        `INSERT INTO almacen_jornadas (inventario_id, almacen_id, zona, dia, responsable_id) VALUES (?, ?, ?, ?, ?)
         RETURNING id`,
      )
      .bind(x.id, almacen, zona, dia, responsable),
  ]);
  return reply<'postAlmacenInventariosByIdJornadas'>(c, { id: r[2]!.results[0]!.id }, 201);
});

inventarios.put('/inventarios/:id/jornadas/:jornada', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const x = await buscar(c, true);
  const j = await jornadaDe(c, x.id);
  const b = await readOpBody<'putAlmacenInventariosByIdJornadasByJornada'>(c);
  const dia = leerDia(b.dia, x);
  const responsable = optionalId(b.responsable_id, 'Quién cuenta');
  if (responsable !== j.responsable_id) await comprobarPersona(db, responsable, orgDe(c.get('user')));
  await db.batch([
    sigueAbierto(db, x.id),
    db.prepare('UPDATE almacen_jornadas SET dia = ?, responsable_id = ? WHERE id = ?').bind(dia, responsable, j.id),
  ]);
  return reply<'putAlmacenInventariosByIdJornadasByJornada'>(c, { ok: true });
});

inventarios.delete('/inventarios/:id/jornadas/:jornada', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const j = await jornadaDe(c, (await buscar(c, true)).id);
  if (j.recuento_id) fail(409, 'Esa jornada ya se ha empezado a contar');
  await db.batch([sinRecuento(db, j.id), db.prepare('DELETE FROM almacen_jornadas WHERE id = ?').bind(j.id)]);
  return reply<'deleteAlmacenInventariosByIdJornadasByJornada'>(c, { ok: true });
});

/** La empieza quien gestiona el almacén o la persona a la que le toca. */
inventarios.post('/inventarios/:id/jornadas/:jornada/empezar', async (c) => {
  requirePermiso(c, 'almacen.consumir');
  const db = c.env.DB;
  const u = c.get('user');
  const x = await buscar(c, true);
  const j = await jornadaDe(c, x.id);
  if (!tiene(u, 'almacen.gestionar') && j.responsable_id !== u.id)
    fail(403, 'La empieza la persona a la que le toca o quien gestiona el almacén');
  if (j.recuento_id) fail(409, 'Esa jornada ya se ha empezado a contar');
  const recuento_id = await abrirRecuento(c, { almacen: j.almacen_id, nombre: x.nombre, zona: j.zona }, [
    sigueAbierto(db, x.id),
    sinRecuento(db, j.id),
    db.prepare('UPDATE almacen_jornadas SET recuento_id = (SELECT MAX(id) FROM recuentos) WHERE id = ?').bind(j.id),
  ]);
  return reply<'postAlmacenInventariosByIdJornadasByJornadaEmpezar'>(c, { recuento_id }, 201);
});

// ─── Cierre e informe ───

inventarios.post('/inventarios/:id/cerrar', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const x = await buscar(c, true);
  const motivo = optionalText((await readOpBody<'postAlmacenInventariosByIdCerrar'>(c)).motivo, 500);
  if (!x.jornadas_hechas) fail(409, 'Todavía no se ha contado nada');
  const fin = finDelDia(await zonaDe(db, orgDe(u)), x.corte);
  const ahora = nowStamp();
  if (ahora <= fin) fail(409, `Se cierra cuando acabe el ${diaEs(x.corte)}, que es el día del inventario`);
  const ninguno = `NOT EXISTS (SELECT 1 FROM almacen_jornadas j JOIN recuentos r ON r.id = j.recuento_id
    WHERE j.inventario_id = ? AND r.estado = 'abierto')`;
  if (!(await db.prepare(`SELECT 1 WHERE ${ninguno}`).bind(x.id).first()))
    fail(409, 'Hay alguna jornada a medio contar: ciérrala antes');
  const sin = (await db
    .prepare(`SELECT COUNT(*) AS n FROM (${LIBRO}) y WHERE y.libro <> 0 AND ${DIFERENCIA('y')} IS NULL`)
    .bind(x.id, fin)
    .first<number>('n'))!;
  const jornadas = x.jornadas_total - x.jornadas_hechas;
  if ((sin || jornadas) && !motivo)
    fail(
      400,
      sin
        ? `${sin === 1 ? 'Queda 1 repuesto' : `Quedan ${sin} repuestos`} sin contar: explica por qué se cierra`
        : 'Hay jornadas sin hacer: explica por qué se cierra',
    );
  await db.batch([
    sigueAbierto(db, x.id),
    exigir(db, ninguno, x.id),
    guardarCorte(db, x.id, fin),
    db
      .prepare(
        `UPDATE almacen_inventario_lineas SET diferencia = ${DIFERENCIA('almacen_inventario_lineas')} WHERE inventario_id = ?1`,
      )
      .bind(x.id),
    db
      .prepare(
        'DELETE FROM almacen_inventario_lineas WHERE inventario_id = ? AND libro = 0 AND COALESCE(diferencia, 0) = 0',
      )
      .bind(x.id),
    db
      .prepare(
        "UPDATE almacen_inventarios SET estado = 'cerrado', motivo = ?, cerrado = ?, cerrado_por = ? WHERE id = ?",
      )
      .bind(motivo, ahora, u.id, x.id),
  ]);
  await apuntar(c, x.id, `Cerrado «${x.nombre}»${sin ? ` con ${sin} sin contar` : ''}`, motivo);
  return reply<'postAlmacenInventariosByIdCerrar'>(c, { ok: true });
});

inventarios.get('/inventarios/:id/informe', async (c) => {
  const x = await buscar(c);
  if (x.estado !== 'cerrado') fail(409, 'El informe sale al cerrar el inventario');
  type Linea = OpResponse<'getAlmacenInventariosByIdInforme'>['lineas'][number];
  const { results } = await c.env.DB.prepare(
    `SELECT l.almacen_id, al.nombre AS almacen,
       CASE WHEN al.tipo = 'propio' THEN NULL ELSE COALESCE(p.nombre, al.nombre) END AS dueno, l.repuesto_id, r.codigo,
       r.descripcion, r.unidad, l.libro, l.diferencia, round(l.libro + COALESCE(l.diferencia, 0), 4) AS hay, l.precio,
       round((l.libro + COALESCE(l.diferencia, 0)) * l.precio, 2) AS valor
     FROM almacen_inventario_lineas l JOIN almacenes al ON al.id = l.almacen_id JOIN repuestos r ON r.id = l.repuesto_id
     LEFT JOIN proveedores p ON p.id = al.propietario_id WHERE l.inventario_id = ? ORDER BY al.nombre, r.codigo`,
  )
    .bind(x.id)
    .all<Linea>();
  return reply<'getAlmacenInventariosByIdInforme'>(c, { duenos: porDueno(results), lineas: results });
});

// ─── Tarea programada ───

/** Guarda lo que había en cada inventario cuyo corte ya ha pasado, con el precio de ese día, y avisa de las jornadas. */
export async function revisarInventarios(db: D1Database, hoy: string): Promise<Notificacion[]> {
  const { results: cortes } = await db
    .prepare(
      `SELECT id, organizacion_id, corte FROM almacen_inventarios x WHERE estado = 'abierto' AND corte < ?
         AND NOT EXISTS (SELECT 1 FROM almacen_inventario_lineas l WHERE l.inventario_id = x.id) LIMIT 20`,
    )
    .bind(hoy)
    .all<{ id: number; organizacion_id: number; corte: string }>();
  for (const x of cortes) await guardarCorte(db, x.id, finDelDia(await zonaDe(db, x.organizacion_id), x.corte)).run();
  const { results } = await db
    .prepare(
      `SELECT j.id, j.inventario_id, j.dia, j.zona, j.responsable_id, al.nombre AS almacen, x.organizacion_id
       FROM almacen_inventarios x JOIN almacen_jornadas j ON j.inventario_id = x.id JOIN almacenes al ON al.id = j.almacen_id
       LEFT JOIN recuentos r ON r.id = j.recuento_id
       WHERE x.estado = 'abierto' AND j.dia <= ? AND COALESCE(r.estado, '') <> 'cerrado' LIMIT 5000`,
    )
    .bind(sumarDias(hoy, 1))
    .all<{
      id: number;
      inventario_id: number;
      dia: string;
      zona: string;
      responsable_id: number | null;
      almacen: string;
      organizacion_id: number;
    }>();
  const ns: Notificacion[] = [];
  for (const j of results) {
    const que = `${j.almacen}${j.zona ? `, zona ${j.zona}` : ''}`;
    const base = {
      ...{ organizacion: j.organizacion_id, tipo: 'material' as const },
      enlace: `/almacen/inventarios/${j.inventario_id}`,
    };
    if (j.dia < hoy) {
      const texto = `${que}: había que contarlo el ${diaEs(j.dia)} y no está acabado`;
      ns.push({ ...base, para: 'almacen.gestionar', texto, clave: `inventario:${j.id}:${j.dia}:tarde` });
    } else if (j.responsable_id)
      ns.push({
        ...{ ...base, para: [j.responsable_id] },
        ...{ texto: `Te toca contar ${que} el ${diaEs(j.dia)}`, clave: `inventario:${j.id}:${j.dia}` },
      });
  }
  return ns;
}
