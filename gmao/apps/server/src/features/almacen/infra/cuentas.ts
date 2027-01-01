import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { optionalNumber, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import type { Notificacion } from '../../notificaciones/infra/notificar.ts';
import { avisoStockBajo } from './avisos.ts';
import { estadoRepuesto, sentenciasMovimiento } from './stock.ts';

/**
 * ¿Cuadran las cuentas del almacén? Lo que dice el programa que hay tiene que ser la suma de lo que entró menos lo que
 * salió. Aquí se mira eso, y que cuadren los lotes, las reservas y lo que se cargó a las órdenes (ADR 0197). Se monta en
 * /api/almacen.
 */
export const cuentas = new Hono<AppEnv>();

type R = OpResponse<'getAlmacenCuentas'>;

/**
 * Las existencias de cada sitio y la suma de sus movimientos, se tengan unas, otros o las dos cosas. Los almacenes
 * copiados a un entorno de prueba empiezan con existencias y sin movimientos, así que no se pueden comparar.
 */
const SALDOS = `SELECT t.repuesto_id, t.almacen_id, round(SUM(t.hay), 4) AS hay, round(SUM(t.libro), 4) AS libro,
    al.organizacion_id, al.nombre AS almacen FROM (
      SELECT repuesto_id, almacen_id, cantidad AS hay, 0 AS libro FROM existencias
      UNION ALL SELECT repuesto_id, almacen_id, 0, cantidad FROM movimientos) t
    JOIN almacenes al ON al.id = t.almacen_id WHERE al.copia_de IS NULL`;
const DISTINTO = 'HAVING abs(SUM(t.hay) - SUM(t.libro)) > 0.0005';
const PIEZA = 'r.id AS repuesto_id, r.codigo, r.descripcion, r.unidad';

cuentas.get('/cuentas', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const [n, descuadres, lotes, reservas, devueltas, sinPrecio] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM existencias e JOIN almacenes al ON al.id = e.almacen_id
         WHERE al.organizacion_id = ? AND al.copia_de IS NULL`,
      )
      .bind(org),
    db
      .prepare(
        `SELECT ${PIEZA}, s.almacen_id, s.almacen, s.hay, s.libro FROM (${SALDOS} AND al.organizacion_id = ?
           GROUP BY t.repuesto_id, t.almacen_id ${DISTINTO}) s JOIN repuestos r ON r.id = s.repuesto_id
         ORDER BY abs(s.hay - s.libro) * r.precio DESC, r.codigo LIMIT 200`,
      )
      .bind(org),
    // Por lotes puede haber menos que en total (lo que no se sabe de qué lote es), pero no más, ni menos que cero.
    db
      .prepare(
        `SELECT ${PIEZA}, x.almacen_id, al.nombre AS almacen, COALESCE(e.cantidad, 0) AS hay, round(SUM(x.n), 4) AS en_lotes,
           MIN(CASE WHEN x.n < -0.0005 THEN lo.codigo END) AS bajo_cero
         FROM (SELECT m.repuesto_id, m.almacen_id, m.lote_id, SUM(m.cantidad) AS n FROM movimientos m
             WHERE m.lote_id IS NOT NULL GROUP BY m.repuesto_id, m.almacen_id, m.lote_id) x
           JOIN almacenes al ON al.id = x.almacen_id JOIN repuestos r ON r.id = x.repuesto_id JOIN lotes lo ON lo.id = x.lote_id
           LEFT JOIN existencias e ON e.repuesto_id = x.repuesto_id AND e.almacen_id = x.almacen_id
         WHERE al.organizacion_id = ? GROUP BY x.repuesto_id, x.almacen_id
         HAVING SUM(x.n) > COALESCE(e.cantidad, 0) + 0.0005 OR MIN(x.n) < -0.0005 ORDER BY r.codigo LIMIT 200`,
      )
      .bind(org),
    db
      .prepare(
        `SELECT ${PIEZA}, COALESCE(h.n, 0) AS hay, round(q.n, 4) AS reservado FROM (
           SELECT x.repuesto_id, SUM(MAX(0, x.cantidad - COALESCE(m.n, 0))) AS n FROM orden_reservas x
             JOIN ordenes o ON o.id = x.orden_id JOIN activos a ON a.id = o.activo_id
             LEFT JOIN (SELECT orden_id, repuesto_id, -SUM(cantidad) AS n FROM movimientos WHERE orden_id IS NOT NULL
               GROUP BY orden_id, repuesto_id) m ON m.orden_id = x.orden_id AND m.repuesto_id = x.repuesto_id
           WHERE a.organizacion_id = ?1 AND o.estado IN ('pendiente', 'asignada', 'en_curso', 'en_espera')
           GROUP BY x.repuesto_id) q
         JOIN repuestos r ON r.id = q.repuesto_id
         LEFT JOIN (SELECT e.repuesto_id, round(SUM(e.cantidad), 4) AS n FROM existencias e
           JOIN almacenes al ON al.id = e.almacen_id WHERE al.organizacion_id = ?1 GROUP BY e.repuesto_id) h ON h.repuesto_id = r.id
         WHERE q.n > COALESCE(h.n, 0) + 0.0005 ORDER BY r.codigo LIMIT 200`,
      )
      .bind(org),
    db.prepare(
      `SELECT ${PIEZA}, o.id AS orden_id, o.titulo, round(m.n, 4) AS de_mas FROM (
         SELECT orden_id, repuesto_id, SUM(cantidad) AS n FROM movimientos WHERE orden_id IS NOT NULL
         GROUP BY orden_id, repuesto_id HAVING SUM(cantidad) > 0.0005) m
       JOIN ordenes o ON o.id = m.orden_id JOIN activos a ON a.id = o.activo_id JOIN repuestos r ON r.id = m.repuesto_id
       WHERE ${filtroActivos(u)} ORDER BY o.id DESC LIMIT 200`,
    ),
    db
      .prepare(
        `SELECT ${PIEZA}, COUNT(*) AS veces, round(-SUM(m.cantidad), 4) AS cantidad FROM movimientos m
           JOIN almacenes al ON al.id = m.almacen_id JOIN repuestos r ON r.id = m.repuesto_id
         WHERE al.organizacion_id = ? AND al.tipo = 'propio' AND m.tipo = 'salida' AND m.orden_id IS NOT NULL
           AND NOT m.precio > 0 AND m.creado >= date('now', '-12 months')
         GROUP BY r.id ORDER BY veces DESC, r.codigo LIMIT 200`,
      )
      .bind(org),
  ]);
  return reply<'getAlmacenCuentas'>(c, {
    revisados: (n!.results[0] as { n: number }).n,
    descuadres: descuadres!.results as unknown as R['descuadres'],
    lotes: lotes!.results as unknown as R['lotes'],
    reservas: reservas!.results as unknown as R['reservas'],
    devueltas: devueltas!.results as unknown as R['devueltas'],
    sin_precio: sinPrecio!.results as unknown as R['sin_precio'],
  });
});

/**
 * Arreglar un descuadre. Ni el programa ni sus movimientos mandan: manda lo contado. Las existencias se igualan a los
 * movimientos y la diferencia con lo contado se apunta como un ajuste, así que después las tres cosas dicen lo mismo.
 */
cuentas.post('/cuentas', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postAlmacenCuentas'>(c);
  const contado = optionalNumber(b.contado, 'Lo que hay de verdad', 0, 1_000_000) ?? fail(400, 'Falta lo que hay');
  const motivo = text(b.motivo, 'qué ha pasado', 300);
  const almacen = Number(b.almacen_id);
  const r = await estadoRepuesto(db, Number(b.repuesto_id), almacen, org);
  const s =
    (await db
      .prepare(`${SALDOS} AND t.repuesto_id = ? AND t.almacen_id = ? GROUP BY t.repuesto_id, t.almacen_id ${DISTINTO}`)
      .bind(r.id, almacen)
      .first<{ hay: number; libro: number; almacen: string }>()) ?? fail(409, 'Esa cuenta ya cuadra');
  if (s.hay !== b.hay || s.libro !== b.libro) fail(409, 'Ha cambiado mientras lo mirabas: vuelve a abrir la página');
  if (contado < r.enLotes - 0.0005)
    fail(409, `Por lotes constan ${r.enLotes}: pon eso, y luego ajusta en su ficha el lote que falta`);
  const codigo = (await db.prepare('SELECT codigo FROM repuestos WHERE id = ?').bind(r.id).first<string>('codigo'))!;
  const diferencia = Math.round((contado - s.libro) * 10_000) / 10_000;
  const LIBRO = `round(COALESCE((SELECT SUM(cantidad) FROM movimientos WHERE repuesto_id = ?1 AND almacen_id = ?2), 0), 4)`;
  const HAY = `round(COALESCE((SELECT cantidad FROM existencias WHERE repuesto_id = ?1 AND almacen_id = ?2), 0), 4)`;
  await db.batch([
    exigir(db, `${LIBRO} = ?3 AND ${HAY} = ?4`, r.id, almacen, s.libro, s.hay),
    db
      .prepare(
        `INSERT INTO existencias (repuesto_id, almacen_id, cantidad) VALUES (?, ?, ?)
         ON CONFLICT (repuesto_id, almacen_id) DO UPDATE SET cantidad = excluded.cantidad`,
      )
      .bind(r.id, almacen, s.libro),
    ...(diferencia
      ? sentenciasMovimiento(db, {
          ...{ repuesto_id: r.id, almacen_id: almacen, tipo: 'ajuste', cantidad: diferencia, precio: r.precio },
          ...{ usuario_id: u.id, comentario: motivo },
        })
      : []),
    auditar(c, {
      ...{ organizacion_id: org, accion: 'almacen.cuadrar', modulo: 'almacen', objeto: `repuesto:${r.id}` },
      detalle: `${codigo} en ${s.almacen}: el programa decía ${s.hay}, los movimientos ${s.libro} y había ${contado}`,
      motivo,
    }),
  ]);
  await avisoStockBajo(db, r.id, org);
  return reply<'postAlmacenCuentas'>(c, { ok: true });
});

/** Cada noche se mira si algo ha dejado de cuadrar. Se avisa una vez, y otra si cambia lo que no cuadra. */
export async function avisosDeCuentas(db: D1Database): Promise<Notificacion[]> {
  const { results } = await db
    .prepare(
      `SELECT organizacion_id AS org, COUNT(*) AS n, MAX(repuesto_id) AS ultimo, round(SUM(hay - libro), 2) AS suma FROM (
         ${SALDOS} GROUP BY t.repuesto_id, t.almacen_id ${DISTINTO}) GROUP BY organizacion_id`,
    )
    .all<{ org: number; n: number; ultimo: number; suma: number }>();
  return results.map((x) => ({
    ...{ para: 'almacen.gestionar' as const, organizacion: x.org, tipo: 'material' as const },
    texto:
      x.n === 1
        ? 'La cuenta de un repuesto no cuadra con lo que ha entrado y salido'
        : `Las cuentas de ${x.n} repuestos no cuadran con lo que ha entrado y salido`,
    ...{ enlace: '/almacen/cuentas', clave: `cuentas:${x.org}:${x.n}:${x.ultimo}:${x.suma}` },
  }));
}
