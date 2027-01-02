import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { optionalId, optionalNumber, optionalText, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';

/**
 * Lo que se ha gastado de los almacenes en consigna y falta por pagar a su dueño (ADR 0210). Solo lleva la cuenta: no
 * apunta gastos, porque el material ya cuenta en la orden para la que salió. Se monta en /api/almacen.
 */
export const consigna = new Hono<AppEnv>();

type Salida = OpResponse<'getAlmacenConsigna'>;
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Lo que sale para usarlo y lo que vuelve. Los recuentos, los traslados y los cambios de dueño no se pagan por aquí. */
const PENDIENTE = `m.liquidacion_id IS NULL AND m.tipo IN ('salida', 'devolucion', 'prestamo')`;

consigna.get('/consigna', async (c) => {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const [almacenes, lineas, hechas, suyas] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT al.id, al.nombre, p.nombre AS propietario FROM almacenes al JOIN proveedores p ON p.id = al.propietario_id
         WHERE al.organizacion_id = ? AND al.tipo = 'consigna' ORDER BY p.nombre, al.codigo`,
      )
      .bind(org),
    db
      .prepare(
        `SELECT x.almacen_id, x.repuesto_id, r.codigo, r.descripcion, r.unidad, x.cantidad, x.ultimo, x.desde,
           COALESCE((SELECT q.precio FROM repuesto_proveedores q WHERE q.repuesto_id = r.id
             AND q.proveedor_id = al.propietario_id AND q.precio IS NOT NULL ORDER BY q.habitual DESC, q.id LIMIT 1),
             r.precio) AS precio
         FROM (SELECT m.almacen_id, m.repuesto_id, round(-SUM(m.cantidad), 4) AS cantidad, max(m.id) AS ultimo,
             min(substr(m.creado, 1, 10)) AS desde FROM movimientos m JOIN almacenes z ON z.id = m.almacen_id
           WHERE z.organizacion_id = ? AND z.tipo = 'consigna' AND ${PENDIENTE} GROUP BY m.almacen_id, m.repuesto_id) x
         JOIN almacenes al ON al.id = x.almacen_id JOIN repuestos r ON r.id = x.repuesto_id
         WHERE x.cantidad <> 0 ORDER BY r.codigo`,
      )
      .bind(org),
    db
      .prepare(
        `SELECT x.id, x.almacen_id, al.nombre AS almacen, p.nombre AS proveedor, x.importe, x.documento, x.notas,
           u.nombre AS usuario, x.creado
         FROM liquidaciones_consigna x JOIN almacenes al ON al.id = x.almacen_id
           JOIN proveedores p ON p.id = x.proveedor_id LEFT JOIN usuarios u ON u.id = x.usuario_id
         WHERE x.organizacion_id = ? ORDER BY x.id DESC LIMIT 50`,
      )
      .bind(org),
    db
      .prepare(
        `SELECT l.liquidacion_id, r.codigo, r.unidad, l.cantidad, l.precio FROM liquidacion_lineas l
           JOIN repuestos r ON r.id = l.repuesto_id
         WHERE l.liquidacion_id IN (SELECT id FROM liquidaciones_consigna WHERE organizacion_id = ? ORDER BY id DESC LIMIT 50)
         ORDER BY r.codigo`,
      )
      .bind(org),
  ]);
  type Linea = Salida['almacenes'][number]['lineas'][number] & { almacen_id: number };
  type Hecha = Salida['hechas'][number];
  return reply<'getAlmacenConsigna'>(c, {
    almacenes: (almacenes!.results as unknown as Omit<Salida['almacenes'][number], 'lineas'>[]).map((al) => ({
      ...al,
      lineas: (lineas!.results as unknown as Linea[]).flatMap(({ almacen_id, ...l }) =>
        almacen_id === al.id ? [l] : [],
      ),
    })),
    hechas: (hechas!.results as unknown as Omit<Hecha, 'lineas'>[]).map((h) => ({
      ...h,
      lineas: (suyas!.results as unknown as (Hecha['lineas'][number] & { liquidacion_id: number })[]).flatMap(
        ({ liquidacion_id, ...l }) => (liquidacion_id === h.id ? [l] : []),
      ),
    })),
  });
});

/** Da por acordado lo que se veía. Si entretanto ha salido algo más de esos repuestos, hay que volver a mirarlo. */
consigna.post('/consigna', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postAlmacenConsigna'>(c);
  const almacen = optionalId(b.almacen_id, 'Almacén') ?? fail(400, 'Falta el almacén');
  const al =
    (await db
      .prepare(
        "SELECT nombre, propietario_id FROM almacenes WHERE id = ? AND organizacion_id = ? AND tipo = 'consigna'",
      )
      .bind(almacen, org)
      .first<{ nombre: string; propietario_id: number }>()) ?? fail(404, 'Ese almacén no está en consigna');
  const documento = text(b.documento, 'el número de la factura o el albarán', 200);
  const notas = optionalText(b.notas, 300);
  if (!Array.isArray(b.lineas) || !b.lineas.length) fail(400, 'Elige qué se paga');
  const lineas = b.lineas.map((l) => ({
    repuesto_id: optionalId(l?.repuesto_id, 'Repuesto') ?? fail(400, 'Falta el repuesto'),
    cantidad: optionalNumber(l?.cantidad, 'Cantidad', -1_000_000, 1_000_000) ?? fail(400, 'Falta la cantidad'),
    precio: optionalNumber(l?.precio, 'Precio', 0, 1_000_000) ?? fail(400, 'Falta el precio'),
  }));
  if (new Set(lineas.map((l) => l.repuesto_id)).size !== lineas.length) fail(400, 'Hay un repuesto dos veces');
  const importe = r2(lineas.reduce((s, l) => s + r2(l.cantidad * l.precio), 0));
  const datos = JSON.stringify(lineas);
  // Las líneas pedidas que ya no coinciden con lo que hay pendiente.
  const DISTINTAS = `SELECT COUNT(*) FROM json_each(?1) j WHERE abs(COALESCE((SELECT -SUM(m.cantidad) FROM movimientos m
      WHERE m.almacen_id = ?2 AND m.repuesto_id = j.value ->> 'repuesto_id' AND ${PENDIENTE}), 0)
    - (j.value ->> 'cantidad')) > 0.0005 OR (j.value ->> 'cantidad') = 0`;
  if (await db.prepare(`${DISTINTAS}`).bind(datos, almacen).first<number>('COUNT(*)'))
    fail(409, 'Lo gastado ha cambiado: vuelve a mirarlo antes de darlo por pagado');
  const ULTIMA = '(SELECT max(id) FROM liquidaciones_consigna)';
  const r = await db.batch<{ id: number }>([
    exigir(db, `(${DISTINTAS}) = 0`, datos, almacen),
    db
      .prepare(
        `INSERT INTO liquidaciones_consigna (organizacion_id, almacen_id, proveedor_id, importe, documento, notas,
           usuario_id) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(org, almacen, al.propietario_id, importe, documento, notas, u.id),
    db
      .prepare(
        `INSERT INTO liquidacion_lineas (liquidacion_id, repuesto_id, cantidad, precio)
         SELECT ${ULTIMA}, value ->> 'repuesto_id', value ->> 'cantidad', value ->> 'precio' FROM json_each(?)`,
      )
      .bind(datos),
    db
      .prepare(
        `UPDATE movimientos AS m SET liquidacion_id = ${ULTIMA} WHERE m.almacen_id = ? AND ${PENDIENTE}
           AND m.repuesto_id IN (SELECT value ->> 'repuesto_id' FROM json_each(?))`,
      )
      .bind(almacen, datos),
    auditar(c, {
      ...{ accion: 'almacen.consigna', modulo: 'almacen', objeto: `almacen:${almacen}`, motivo: documento },
      detalle: `${al.nombre}: ${importe.toLocaleString('es-ES')} € de ${lineas.length} repuestos`,
    }),
  ]);
  return reply<'postAlmacenConsigna'>(c, { id: r[1]!.results[0]!.id, importe }, 201);
});
