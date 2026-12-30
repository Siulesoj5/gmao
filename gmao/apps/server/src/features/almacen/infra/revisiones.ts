import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { enPrueba, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalId, optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { comprobarControlesDeEntrada } from '../../calidad/infra/controles.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { precioSinEntrada } from '../domain/valoracion.ts';
import { leerLotes } from '../domain/lotes.ts';
import { avisoStockBajo } from './avisos.ts';
import { comprobarLotes, loteQueSale } from './lotes.ts';
import { estadoRepuesto, sentenciasEntrada, sentenciasMovimiento } from './stock.ts';

/**
 * Lo que llega y hay que mirar antes de usarlo, y lo que se devuelve al proveedor. Mientras está por revisar no cuenta
 * en las existencias: al aceptarlo entra, y lo rechazado no llega a entrar. Se monta en /api/almacen.
 */
export const revisiones = new Hono<AppEnv>();

const DESTINOS = ['reponer', 'devolver', 'desechar'] as const;
type Revision = OpResponse<'getAlmacenRevisiones'>[number];

const CONSULTA = `SELECT x.id, l.pedido_id, pv.nombre AS proveedor, l.repuesto_id, r.codigo, r.descripcion, r.unidad,
    r.control, x.almacen_id, al.nombre AS almacen, x.cantidad, p.nombre AS recibido_por, x.creado, x.aceptada, x.rechazada,
    x.destino, x.comentario, q.nombre AS decidido_por, x.decidido
  FROM revisiones_entrada x JOIN pedido_lineas l ON l.id = x.pedido_linea_id JOIN pedidos pd ON pd.id = l.pedido_id
    JOIN proveedores pv ON pv.id = pd.proveedor_id JOIN repuestos r ON r.id = l.repuesto_id
    JOIN almacenes al ON al.id = x.almacen_id LEFT JOIN usuarios p ON p.id = x.recibido_por
    LEFT JOIN usuarios q ON q.id = x.decidido_por
  WHERE pd.organizacion_id = ?1`;

/** Lo que falta por revisar y, detrás, lo último que se ha decidido. */
revisiones.get('/revisiones', async (c) => {
  const pedido = optionalId(c.req.query('pedido_id') || null, 'Pedido');
  const { results } = await c.env.DB.prepare(
    `${CONSULTA} AND (?2 IS NULL OR l.pedido_id = ?2)
     ORDER BY x.decidido IS NOT NULL, CASE WHEN x.decidido IS NULL THEN x.id ELSE -x.id END LIMIT 200`,
  )
    .bind(orgDe(c.get('user')), pedido)
    .all<Revision>();
  return reply<'getAlmacenRevisiones'>(c, results);
});

/** El pedido vuelve a esperar lo que se ha devuelto para que lo repongan. */
const esperarReposicion = (db: D1Database, linea: number, pedido: number, cantidad: number) => [
  db.prepare('UPDATE pedido_lineas SET recibida = round(recibida - ?, 4) WHERE id = ?').bind(cantidad, linea),
  db.prepare("UPDATE pedidos SET estado = 'parcial' WHERE id = ?").bind(pedido),
];
const noSeQueda = (db: D1Database, linea: number, cantidad: number) =>
  db.prepare('UPDATE pedido_lineas SET devuelta = round(devuelta + ?, 4) WHERE id = ?').bind(cantidad, linea);
/** Cuenta como incidencia del pedido, que es lo que mira la ficha del proveedor. */
const apuntarIncidencia = (db: D1Database, pedido: number, texto: string) =>
  db.prepare("UPDATE pedidos SET incidencia = trim(incidencia || ' ' || ?) WHERE id = ?").bind(texto, pedido);

/** Si la línea salió de una solicitud, avisa a quien la hizo de que ya lo tiene. */
export const avisarLlegada = (
  db: D1Database,
  lineaPedido: number,
  cantidad: number,
  que: string,
  usuario: number,
): D1PreparedStatement =>
  db
    .prepare(
      `INSERT INTO notificaciones (usuario_id, tipo, texto, enlace)
       SELECT s.creado_por, 'compra', ?, '/almacen/solicitudes/' || s.id FROM pedido_lineas pl
         JOIN solicitud_compra_lineas l ON l.id = pl.solicitud_linea_id JOIN solicitudes_compra s ON s.id = l.solicitud_id
         JOIN usuarios u ON u.id = s.creado_por AND u.activo = 1
       WHERE pl.id = ? AND s.creado_por <> ?`,
    )
    .bind(`Ha llegado lo que pediste: ${cantidad} de ${que}`, lineaPedido, usuario);

/** Aceptar todo, una parte o nada. Lo aceptado entra en el almacén; de lo demás se dice por qué y qué se hace con ello. */
revisiones.post('/revisiones/:id/decision', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const r =
    (await db
      .prepare(
        `SELECT x.id, x.cantidad, x.almacen_id, x.decidido, x.pedido_linea_id, l.pedido_id, l.repuesto_id, l.precio,
           r.codigo, r.descripcion, pd.referencia
         FROM revisiones_entrada x JOIN pedido_lineas l ON l.id = x.pedido_linea_id
           JOIN pedidos pd ON pd.id = l.pedido_id JOIN repuestos r ON r.id = l.repuesto_id
         WHERE x.id = ? AND pd.organizacion_id = ?`,
      )
      .bind(param(c), orgDe(u))
      .first<{
        id: number;
        cantidad: number;
        almacen_id: number;
        decidido: string | null;
        pedido_linea_id: number;
        pedido_id: number;
        repuesto_id: number;
        precio: number;
        codigo: string;
        descripcion: string;
        referencia: string;
      }>()) ?? fail(404, 'Esa revisión no existe');
  if (r.decidido) fail(409, 'Eso ya está revisado');
  const b = await readOpBody<'postAlmacenRevisionesByIdDecision'>(c);
  const aceptada = optionalNumber(b.aceptada, 'Cantidad que vale', 0, 1_000_000) ?? fail(400, 'Falta cuánto vale');
  if (aceptada > r.cantidad) fail(400, `Solo han llegado ${r.cantidad}`);
  if (u.modulos.mejora) await comprobarControlesDeEntrada(db, r.id, aceptada);
  const rechazada = Math.round((r.cantidad - aceptada) * 10_000) / 10_000;
  const comentario = rechazada ? text(b.comentario, 'qué le pasa', 300) : optionalText(b.comentario, 300);
  const destino = rechazada ? oneOf(b.destino, DESTINOS, 'Qué se hace con lo que no vale') : null;
  const e = await estadoRepuesto(db, r.repuesto_id, r.almacen_id, orgDe(u));
  const entran = aceptada ? leerLotes(b.lotes, e.control, aceptada, r.codigo) : [];
  await comprobarLotes(db, orgDe(u), [{ repuesto_id: e.id, control: e.control, lotes: entran }]);
  await db.batch([
    exigir(db, '(SELECT decidido FROM revisiones_entrada WHERE id = ?) IS NULL', r.id),
    db
      .prepare(
        `UPDATE revisiones_entrada SET aceptada = ?, rechazada = ?, destino = ?, comentario = ?, decidido_por = ?,
           decidido = ? WHERE id = ?`,
      )
      .bind(aceptada, rechazada, destino, comentario, u.id, nowStamp(), r.id),
    ...(aceptada
      ? [
          ...sentenciasEntrada(
            db,
            e,
            {
              ...{ almacen_id: r.almacen_id, cantidad: aceptada, precio: r.precio, pedido_id: r.pedido_id },
              ...{ usuario_id: u.id, comentario: `Pedido ${r.referencia || r.pedido_id}, revisado`, lotes: entran },
            },
            enPrueba(u),
          ),
          avisarLlegada(db, r.pedido_linea_id, aceptada, r.descripcion, u.id),
        ]
      : []),
    ...(rechazada
      ? [
          ...(destino === 'reponer'
            ? esperarReposicion(db, r.pedido_linea_id, r.pedido_id, rechazada)
            : [noSeQueda(db, r.pedido_linea_id, rechazada)]),
          apuntarIncidencia(db, r.pedido_id, `No valen ${rechazada} de ${r.codigo}: ${comentario}.`),
        ]
      : []),
  ]);
  return reply<'postAlmacenRevisionesByIdDecision'>(c, { ok: true });
});

/** Devolver al proveedor algo de un pedido que ya había entrado en el almacén. */
revisiones.post('/pedidos/:id/devolucion', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postAlmacenPedidosByIdDevolucion'>(c);
  const l =
    (await db
      .prepare(
        `SELECT l.id, l.pedido_id, l.repuesto_id, l.precio, r.codigo, l.recibida, l.devuelta,
           l.recibida - l.devuelta - COALESCE((SELECT SUM(cantidad) FROM revisiones_entrada
             WHERE pedido_linea_id = l.id AND decidido IS NULL), 0) AS quedan
         FROM pedido_lineas l JOIN pedidos pd ON pd.id = l.pedido_id JOIN repuestos r ON r.id = l.repuesto_id
         WHERE l.pedido_id = ? AND l.id = ? AND pd.organizacion_id = ?`,
      )
      .bind(param(c), Number(b.linea_id) || 0, orgDe(u))
      .first<{
        id: number;
        pedido_id: number;
        repuesto_id: number;
        precio: number;
        codigo: string;
        recibida: number;
        devuelta: number;
        quedan: number;
      }>()) ?? fail(404, 'Esa línea no es de este pedido');
  const cantidad = optionalNumber(b.cantidad, 'Cantidad', 0.001, 1_000_000) ?? fail(400, 'Falta cuánto se devuelve');
  const quedan = Math.round(l.quedan * 10_000) / 10_000;
  if (cantidad > quedan) fail(409, `De este pedido solo se pueden devolver ${quedan}`);
  const motivo = text(b.motivo, 'por qué se devuelve', 200);
  const almacen = optionalId(b.almacen_id, 'Almacén') ?? fail(400, 'Elige de qué almacén sale');
  const r = await estadoRepuesto(db, l.repuesto_id, almacen, orgDe(u));
  if (cantidad > r.enAlmacen) fail(409, `En ese almacén solo hay ${r.enAlmacen}`);
  const lote_id = await loteQueSale(db, orgDe(u), r, almacen, b.lote_id, cantidad, false);
  await db.batch([
    exigir(
      db,
      '(SELECT round(recibida, 4) = round(?, 4) AND round(devuelta, 4) = round(?, 4) FROM pedido_lineas WHERE id = ?)',
      l.recibida,
      l.devuelta,
      l.id,
    ),
    ...sentenciasMovimiento(db, {
      ...{ repuesto_id: r.id, almacen_id: almacen, tipo: 'devolucion_proveedor', cantidad: -cantidad },
      ...{ precio: l.precio, pedido_id: l.pedido_id, usuario_id: u.id, comentario: motivo, lote_id },
    }),
    exigir(db, '(SELECT cantidad FROM existencias WHERE repuesto_id = ? AND almacen_id = ?) >= 0', r.id, almacen),
    ...(b.reponer === true ? esperarReposicion(db, l.id, l.pedido_id, cantidad) : [noSeQueda(db, l.id, cantidad)]),
    apuntarIncidencia(db, l.pedido_id, `Devueltos ${cantidad} de ${l.codigo}: ${motivo}.`),
    ...(enPrueba(u)
      ? []
      : [
          db
            .prepare('UPDATE repuestos SET precio = ? WHERE id = ?')
            .bind(precioSinEntrada(r.total, r.precio, cantidad, l.precio), r.id),
        ]),
  ]);
  await avisoStockBajo(db, r.id, orgDe(u));
  return reply<'postAlmacenPedidosByIdDevolucion'>(c, { ok: true });
});

/** Aviso de que hay algo por revisar, para quien lleva el almacén. */
export const avisarRevision = (db: D1Database, org: number, pedido: number, salvo: number) =>
  sentenciasNotificar(db, {
    ...{ para: 'almacen.gestionar', organizacion: org, salvo, tipo: 'compra', enlace: '/almacen/revisiones' },
    texto: `Ha llegado material del pedido ${pedido} que hay que revisar antes de usarlo`,
  });
