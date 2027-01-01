import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe } from '../../../shared/acceso.ts';
import { type OpResponse, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, optionalDate } from '../../../shared/http.ts';
import { noConformidadesVisibles } from '../../calidad/infra/http.ts';
import { COSTE_ORDEN, NC_DE_ORDEN } from '../../calidad/infra/coste.ts';
import { DIAS_REPETITIVA } from '../../correctivo/domain/historial.ts';
import { cargosVisibles } from './cargos.ts';
import { juntar, type Partida } from '../domain/sale-mal.ts';

/**
 * Lo que cuesta lo que sale mal (ADR 0188): arreglar las no conformidades, volver a arreglar lo mismo y tirar material
 * que llegó mal. Lo que se paga por cada cosa se cuenta una sola vez. Se monta en /api/costes.
 */
export const saleMal = new Hono<AppEnv>();
type Datos = OpResponse<'getCostesSaleMal'>;
const r2 = (n: number) => Math.round(n * 100) / 100;

/** La misma avería otra vez: la misma pieza de la misma máquina, antes de los días que ya usa el historial de averías. */
const REPETIDA = `(SELECT MAX(e.id) FROM ordenes e WHERE e.activo_id = o.activo_id AND e.elemento_id = o.elemento_id
  AND e.id <> o.id AND e.tipo = 'correctiva' AND e.estado IN ('terminada', 'cerrada') AND e.fin < o.creada
  AND julianday(o.creada) - julianday(e.fin) <= ${DIAS_REPETITIVA})`;

saleMal.get('/sale-mal', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const hoy = nowStamp().slice(0, 10);
  const hasta = optionalDate(c.req.query('hasta') || null, 'Hasta') ?? hoy;
  const desde =
    optionalDate(c.req.query('desde') || null, 'Desde') ??
    `${String(Number(hasta.slice(0, 4)) - 1)}${hasta.slice(4)}`.replace('-02-29', '-02-28');
  if (desde > hasta) fail(400, 'No puede acabar antes de empezar');
  if (Date.parse(hasta) - Date.parse(desde) > 5 * 366 * 86_400_000) fail(400, 'Como mucho, cinco años de una vez');
  const ver = filtroActivos(u);
  const org = orgDe(u);
  const CERRADAS = `o.estado IN ('terminada', 'cerrada') AND substr(o.fin, 1, 10) BETWEEN ?1 AND ?2 AND ${ver}
    AND NOT EXISTS (SELECT 1 FROM orden_inversiones i WHERE i.orden_id = o.id AND i.estado = 'si')`;
  const NC = `n.id AS nc_id, n.referencia AS nc_referencia, n.titulo AS nc_titulo, n.origen AS nc_origen`;
  const [ordenes, gastos, material, totales, piezas] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT CASE WHEN n.id IS NOT NULL THEN 'arreglar' ELSE 'repetidas' END AS que, substr(w.fin, 1, 7) AS mes, w.id AS orden_id,
           w.titulo, w.activo_codigo, w.antes, w.importe, ${NC}
         FROM (SELECT o.id, o.titulo, o.fin, a.codigo AS activo_codigo, ${COSTE_ORDEN} AS importe,
             ${NC_DE_ORDEN} AS nc,
             CASE WHEN o.tipo = 'correctiva' AND o.elemento_id IS NOT NULL AND o.sigue_a IS NULL AND o.parte_de IS NULL
               THEN ${REPETIDA} END AS antes
           FROM ordenes o JOIN activos a ON a.id = o.activo_id WHERE ${CERRADAS}) w
         LEFT JOIN no_conformidades n ON n.id = w.nc WHERE w.nc IS NOT NULL OR w.antes IS NOT NULL`,
      )
      .bind(desde, hasta),
    db
      .prepare(
        `SELECT CASE x.clase WHEN 'recuperacion' THEN 'recuperado' ELSE 'gastos' END AS que, substr(x.fecha, 1, 7) AS mes,
           NULL AS orden_id, x.concepto AS titulo, NULL AS activo_codigo, NULL AS antes, x.importe, ${NC}
         FROM cargos x JOIN no_conformidades n ON n.id = x.no_conformidad_id
         WHERE x.anulado IS NULL AND x.fecha BETWEEN ?1 AND ?2 AND ${cargosVisibles(u)}`,
      )
      .bind(desde, hasta),
    // Lo que se devuelve o se repone no lo paga la casa: solo cuenta lo que se tira. No es de ninguna máquina.
    db
      .prepare(
        `SELECT 'material' AS que, substr(v.decidido, 1, 7) AS mes, NULL AS orden_id, r.codigo AS titulo,
           NULL AS activo_codigo, NULL AS antes, v.rechazada * l.precio AS importe,
           NULL AS nc_id, NULL AS nc_referencia, NULL AS nc_titulo, NULL AS nc_origen
         FROM revisiones_entrada v JOIN pedido_lineas l ON l.id = v.pedido_linea_id JOIN pedidos p ON p.id = l.pedido_id
           JOIN repuestos r ON r.id = l.repuesto_id
         WHERE v.destino = 'desechar' AND v.rechazada > 0 AND substr(v.decidido, 1, 10) BETWEEN ?1 AND ?2
           AND p.organizacion_id = ?3 AND ${u.activos ? 0 : 1} = 1`,
      )
      .bind(desde, hasta, org),
    db
      .prepare(
        `SELECT o.tipo = 'correctiva' AS averia, SUM(${COSTE_ORDEN}) AS importe
         FROM ordenes o JOIN activos a ON a.id = o.activo_id WHERE ${CERRADAS} GROUP BY 1`,
      )
      .bind(desde, hasta),
    db
      .prepare(
        `SELECT COALESCE(SUM(x.piezas), 0) AS piezas, COALESCE(SUM(x.piezas - x.piezas_buenas), 0) AS malas
         FROM produccion x JOIN activos a ON a.id = x.activo_id WHERE x.fecha BETWEEN ?1 AND ?2 AND ${ver}`,
      )
      .bind(desde, hasta),
  ]);
  const partidas = [ordenes!, gastos!, material!].flatMap((x) => x.results) as unknown as Partida[];
  // El título de una no conformidad de una máquina que no se ve no sale: su importe ya se ha quitado por la máquina.
  const { results: visibles } = await db
    .prepare(
      `SELECT x.id FROM no_conformidades x LEFT JOIN activos a ON a.id = x.activo_id
       WHERE x.id IN (SELECT value FROM json_each(?)) AND ${noConformidadesVisibles(u)}`,
    )
    .bind(JSON.stringify([...new Set(partidas.flatMap((p) => (p.nc_id === null ? [] : [p.nc_id])))]))
    .all<{ id: number }>();
  const t = totales!.results as { averia: 0 | 1; importe: number }[];
  const de = (averia: 0 | 1) => r2(t.find((x) => x.averia === averia)?.importe ?? 0);
  const p = piezas!.results[0] as { piezas: number; malas: number };
  return reply<'getCostesSaleMal'>(c, {
    ...{ desde, hasta },
    ...juntar(partidas, desde, hasta, new Set(visibles.map((x) => x.id))),
    ...{ averias: de(1), resto: de(0), piezas: p.piezas, piezas_malas: p.malas },
  } satisfies Datos);
});
