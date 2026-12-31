import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { oneOf, optionalDate, optionalId, optionalInteger, param, text } from '../../../shared/http.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import { avisosDe, clasificarAbc, rotacionAnual } from '../domain/analisis.ts';

/**
 * Análisis del almacén: en qué se va el dinero (ABC), qué no se mueve, qué sobra y qué no llega; los cálculos que se
 * guardan y qué se decide con lo que sobra. El material de otros no cuenta. Se monta en /api/almacen.
 */
export const analisis = new Hono<AppEnv>();

type Analisis = OpResponse<'getAlmacenAnalisis'>;
const DIAS_CADUCA = 90;
const r2 = (n: number) => Math.round(n * 100) / 100;

function leerReglas(b: { meses?: unknown; corte_a?: unknown; corte_b?: unknown }) {
  const meses = optionalInteger(b.meses, 'Meses', 1, 36) ?? 12;
  const corte_a = optionalInteger(b.corte_a, 'Hasta dónde llega la clase A', 1, 98) ?? 80;
  const corte_b = optionalInteger(b.corte_b, 'Hasta dónde llega la clase B', 2, 99) ?? 95;
  if (corte_b <= corte_a) fail(400, 'La clase B tiene que llegar más lejos que la A');
  const hasta = new Date().toISOString().slice(0, 10);
  const dias = Math.round((meses * 365) / 12);
  return { meses, corte_a, corte_b, desde: sumarDias(hasta, -dias), hasta, dias };
}

/** Lo gastado y lo que hay de cada artículo, clasificado. */
async function calcular(db: D1Database, org: number, g: ReturnType<typeof leerReglas>) {
  const [hay, mov, lotes, camino, fichas] = await db.batch<Record<string, never>>([
    db
      .prepare(
        `SELECT e.repuesto_id AS id, SUM(e.cantidad) AS hay, SUM(CASE WHEN al.tipo = 'propio' THEN e.cantidad ELSE 0 END) AS propio
         FROM existencias e JOIN almacenes al ON al.id = e.almacen_id
         WHERE al.organizacion_id = ? AND al.tipo <> 'terceros' GROUP BY e.repuesto_id`,
      )
      .bind(org),
    // Un traslado resta en un almacén y suma en otro: en el cambio de existencias se compensa.
    db
      .prepare(
        `SELECT m.repuesto_id AS id, MIN(m.creado) AS primero,
           MAX(CASE WHEN m.tipo = 'salida' THEN substr(m.creado, 1, 10) END) AS ultima,
           SUM(CASE WHEN m.creado >= ?2 THEN m.cantidad ELSE 0 END) AS cambio,
           SUM(CASE WHEN m.creado >= ?2 AND m.tipo IN ('salida', 'devolucion') THEN -m.cantidad ELSE 0 END) AS gastado,
           SUM(CASE WHEN m.creado >= ?2 AND m.tipo IN ('salida', 'devolucion') THEN -m.cantidad * m.precio ELSE 0 END)
             AS importe
         FROM movimientos m JOIN almacenes al ON al.id = m.almacen_id
         WHERE al.organizacion_id = ?1 AND al.tipo <> 'terceros' GROUP BY m.repuesto_id`,
      )
      .bind(org, g.desde),
    db
      .prepare(
        `SELECT l.repuesto_id AS id, MIN(l.caduca) AS caduca FROM lotes l
         WHERE l.organizacion_id = ? AND l.caduca <= ?
           AND (SELECT SUM(m.cantidad) FROM movimientos m WHERE m.lote_id = l.id) > 0 GROUP BY l.repuesto_id`,
      )
      .bind(org, sumarDias(g.hasta, DIAS_CADUCA)),
    db
      .prepare(
        `SELECT DISTINCT l.repuesto_id AS id FROM pedidos x JOIN pedido_lineas l ON l.pedido_id = x.id
         WHERE x.organizacion_id = ? AND x.estado IN ('pedido', 'parcial') AND l.recibida < l.cantidad`,
      )
      .bind(org),
    db.prepare(
      `SELECT r.id, r.codigo, r.descripcion, r.unidad, r.precio, r.critico, r.stock_maximo, f.nombre AS familia,
         p.plazo_entrega_dias AS plazo_dias
       FROM repuestos r LEFT JOIN familias_repuesto f ON f.codigo = r.familia
       LEFT JOIN proveedores p ON p.id = r.proveedor_id ORDER BY r.codigo`,
    ),
  ]);
  const porId = <T>(r: { results: unknown[] } | undefined) =>
    new Map((r!.results as (T & { id: number })[]).map((x) => [x.id, x]));
  const existencias = porId<{ hay: number; propio: number }>(hay);
  const movido = porId<{ primero: string; ultima: string | null; cambio: number; gastado: number; importe: number }>(
    mov,
  );
  const caducan = porId<{ caduca: string }>(lotes);
  const pedidos = porId(camino);
  const filas = fichas!.results as unknown as {
    id: number;
    codigo: string;
    descripcion: string;
    unidad: string;
    precio: number;
    critico: number;
    stock_maximo: number | null;
    familia: string | null;
    plazo_dias: number | null;
  }[];
  const articulos = filas.flatMap((f) => {
    const e = existencias.get(f.id);
    const m = movido.get(f.id);
    const hay = e?.hay ?? 0;
    const gastado = Math.max(0, m?.gastado ?? 0);
    if (!hay && !gastado) return [];
    const alEmpezar = hay - (m?.cambio ?? 0);
    const { cobertura_dias, avisos } = avisosDe({
      ...{ existencias: hay, gastado, dias: g.dias, critico: Boolean(f.critico), maximo: f.stock_maximo },
      ...{ estaba: !m || m.primero < g.desde, plazo_dias: f.plazo_dias, en_camino: pedidos.has(f.id) },
      caduca: caducan.has(f.id),
    });
    const { id, codigo, descripcion, unidad, familia, critico } = f;
    return [
      {
        ...{ id, codigo, descripcion, unidad, familia, critico, existencias: r2(hay), cobertura_dias, avisos },
        ...{ valor: r2((e?.propio ?? 0) * f.precio), gastado: r2(gastado), importe: r2(Math.max(0, m?.importe ?? 0)) },
        rotacion: rotacionAnual(gastado, alEmpezar, hay, g.dias),
        ...{ ultima_salida: m?.ultima ?? null, caduca: caducan.get(f.id)?.caduca ?? null },
        media: ((Math.max(0, alEmpezar) + hay) / 2) * f.precio,
      },
    ];
  });
  return { articulos, clases: clasificarAbc(articulos, g.corte_a, g.corte_b) };
}

analisis.get('/analisis', async (c) => {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const { dias, ...g } = leerReglas(c.req.query());
  const [{ articulos, clases }, guardados, puestas, decididas] = await Promise.all([
    calcular(db, org, { ...g, dias }),
    db
      .prepare(
        `SELECT x.id, x.nombre, x.desde, x.hasta, x.corte_a, x.corte_b, x.creado, p.nombre AS creado_por
         FROM abc_calculos x LEFT JOIN usuarios p ON p.id = x.creado_por WHERE x.organizacion_id = ?
         ORDER BY x.id DESC LIMIT 50`,
      )
      .bind(org)
      .all<Analisis['guardados'][number]>(),
    db
      .prepare(
        `SELECT repuesto_id, COALESCE(clase_revisada, clase) AS clase FROM abc_lineas
         WHERE calculo_id = (SELECT MAX(id) FROM abc_calculos WHERE organizacion_id = ?)`,
      )
      .bind(org)
      .all<{ repuesto_id: number; clase: 'A' | 'B' | 'C' }>(),
    db
      .prepare(
        `SELECT x.repuesto_id, x.decision, x.causa, x.revisar_el, x.creado, p.nombre AS creado_por,
           alt.codigo AS alternativa FROM sobrantes x LEFT JOIN usuarios p ON p.id = x.creado_por
         LEFT JOIN repuestos alt ON alt.id = x.alternativa_id
         WHERE x.id IN (SELECT MAX(id) FROM sobrantes WHERE organizacion_id = ? GROUP BY repuesto_id)`,
      )
      .bind(org)
      .all<{ repuesto_id: number } & NonNullable<Analisis['articulos'][number]['decision']>>(),
  ]);
  const clase = new Map(clases.map((x) => [x.id, x]));
  const guardada = new Map(puestas.results.map((x) => [x.repuesto_id, x.clase]));
  const decision = new Map(decididas.results.map(({ repuesto_id, ...d }) => [repuesto_id, d]));
  const suma = (f: (a: (typeof articulos)[number]) => number) => r2(articulos.reduce((s, a) => s + f(a), 0));
  const media = suma((a) => a.media);
  const importe = suma((a) => a.importe);
  return reply<'getAlmacenAnalisis'>(c, {
    ...g,
    valor: suma((a) => a.valor),
    importe,
    rotacion: media > 0 ? r2((importe * 365) / dias / media) : null,
    valor_parado: suma((a) => (a.avisos.includes('parado') ? a.valor : 0)),
    guardados: guardados.results,
    articulos: articulos
      .map((a) => {
        const resto: Omit<typeof a, 'media'> & { media?: number } = { ...a };
        delete resto.media;
        const x = clase.get(a.id);
        return {
          ...resto,
          ...{ porcentaje: x?.porcentaje ?? 0, acumulado: x?.acumulado ?? null, clase: x?.clase ?? null },
          ...{ clase_guardada: guardada.get(a.id) ?? null, decision: decision.get(a.id) ?? null },
        };
      })
      .sort((a, b) => b.importe - a.importe || b.valor - a.valor || a.id - b.id),
  });
});

analisis.post('/analisis', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postAlmacenAnalisis'>(c);
  const nombre = text(b.nombre, 'el nombre', 100);
  const g = leerReglas(b);
  const { clases } = await calcular(db, org, g);
  if (!clases.length) fail(409, 'No se ha gastado nada en ese tiempo, así que no hay nada que clasificar');
  const r = await db.batch<{ id: number }>([
    db
      .prepare(
        `INSERT INTO abc_calculos (organizacion_id, nombre, desde, hasta, corte_a, corte_b, creado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(org, nombre, g.desde, g.hasta, g.corte_a, g.corte_b, u.id),
    db
      .prepare(
        `INSERT INTO abc_lineas (calculo_id, repuesto_id, unidades, importe, porcentaje, acumulado, clase)
         SELECT (SELECT MAX(id) FROM abc_calculos), value ->> 'id', value ->> 'gastado', value ->> 'importe',
           value ->> 'porcentaje', value ->> 'acumulado', value ->> 'clase' FROM json_each(?)`,
      )
      .bind(JSON.stringify(clases)),
    auditar(c, {
      ...{ organizacion_id: org, accion: 'almacen.clasificar', modulo: 'almacen', objeto: 'abc_calculos' },
      detalle: nombre,
    }),
  ]);
  return reply<'postAlmacenAnalisis'>(c, { id: r[0]!.results[0]!.id }, 201);
});

async function guardado(c: Context<AppEnv>) {
  return (
    (await c.env.DB.prepare(
      `SELECT x.id, x.nombre, x.desde, x.hasta, x.corte_a, x.corte_b, x.creado, p.nombre AS creado_por
       FROM abc_calculos x LEFT JOIN usuarios p ON p.id = x.creado_por WHERE x.id = ? AND x.organizacion_id = ?`,
    )
      .bind(param(c), orgDe(c.get('user')))
      .first<Analisis['guardados'][number]>()) ?? fail(404, 'Esa clasificación no existe')
  );
}

analisis.get('/analisis/:id', async (c) => {
  const x = await guardado(c);
  const { results } = await c.env.DB.prepare(
    `SELECT r.id, r.codigo, r.descripcion, r.unidad, l.unidades, l.importe, l.porcentaje, l.acumulado, l.clase,
       l.clase_revisada, l.motivo, p.nombre AS revisada_por
     FROM abc_lineas l JOIN repuestos r ON r.id = l.repuesto_id LEFT JOIN usuarios p ON p.id = l.revisada_por
     WHERE l.calculo_id = ? ORDER BY l.importe DESC, r.id`,
  )
    .bind(x.id)
    .all<OpResponse<'getAlmacenAnalisisById'>['articulos'][number]>();
  return reply<'getAlmacenAnalisisById'>(c, { ...x, articulos: results });
});

analisis.put('/analisis/:id/articulos/:articulo', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const x = await guardado(c);
  const articulo = param(c, 'articulo');
  const linea =
    (await db
      .prepare('SELECT clase FROM abc_lineas WHERE calculo_id = ? AND repuesto_id = ?')
      .bind(x.id, articulo)
      .first<{ clase: string }>()) ?? fail(404, 'Ese repuesto no está en la clasificación');
  const b = await readOpBody<'putAlmacenAnalisisByIdArticulosByArticulo'>(c);
  const clase = oneOf(b.clase, ['A', 'B', 'C'] as const, 'Clase');
  // Volver a la calculada quita la corrección.
  const cambia = clase !== linea.clase;
  const motivo = cambia ? text(b.motivo, 'por qué', 300) : '';
  await db.batch([
    db
      .prepare(
        `UPDATE abc_lineas SET clase_revisada = ?, motivo = ?, revisada_por = ?
         WHERE calculo_id = ? AND repuesto_id = ?`,
      )
      .bind(cambia ? clase : null, motivo, cambia ? u.id : null, x.id, articulo),
    auditar(c, {
      ...{ organizacion_id: orgDe(u), accion: 'almacen.cambiar_clase', modulo: 'almacen', objeto: 'repuestos' },
      ...{ objeto_id: articulo, detalle: `Clase ${clase} en «${x.nombre}»` },
    }),
  ]);
  return reply<'putAlmacenAnalisisByIdArticulosByArticulo'>(c, { ok: true });
});

analisis.post('/repuestos/:id/sobrante', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const id = param(c);
  const hay =
    (await db
      .prepare(
        `SELECT r.precio, COALESCE((SELECT SUM(e.cantidad) FROM existencias e JOIN almacenes al ON al.id = e.almacen_id
           WHERE e.repuesto_id = r.id AND al.organizacion_id = ? AND al.tipo = 'propio'), 0) AS cantidad
         FROM repuestos r WHERE r.id = ?`,
      )
      .bind(org, id)
      .first<{ precio: number; cantidad: number }>()) ?? fail(404, 'Ese repuesto no existe');
  const b = await readOpBody<'postAlmacenRepuestosByIdSobrante'>(c);
  const decision = oneOf(b.decision, ['mantener', 'consumir', 'devolver', 'reparar', 'baja'] as const, 'Qué se hace');
  const causa = text(b.causa, 'por qué', 500);
  const revisar = optionalDate(b.revisar_el, 'Volver a mirarlo');
  const alternativa = optionalId(b.alternativa_id, 'El repuesto que lo sustituye');
  if (alternativa === id) fail(400, 'Un repuesto no se sustituye a sí mismo');
  if (alternativa && !(await db.prepare('SELECT 1 FROM repuestos WHERE id = ?').bind(alternativa).first()))
    fail(400, 'El repuesto que lo sustituye no existe');
  await db.batch([
    db
      .prepare(
        `INSERT INTO sobrantes (organizacion_id, repuesto_id, causa, decision, alternativa_id, existencias, valor,
           revisar_el, creado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(org, id, causa, decision, alternativa, hay.cantidad, r2(hay.cantidad * hay.precio), revisar, u.id),
    auditar(c, {
      ...{ organizacion_id: org, accion: 'almacen.decidir_sobrante', modulo: 'almacen', objeto: 'repuestos' },
      ...{ objeto_id: id, detalle: decision },
    }),
  ]);
  return reply<'postAlmacenRepuestosByIdSobrante'>(c, { ok: true }, 201);
});
