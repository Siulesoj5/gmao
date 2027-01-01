import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { enPrueba, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { precioSinEntrada } from '../domain/valoracion.ts';
import { avisoStockBajo } from './avisos.ts';
import { loteQueSale } from './lotes.ts';
import { comprobarSitio, conMotivo } from './sitio.ts';
import { estadoRepuesto, sentenciasMovimiento, type TipoMovimiento } from './stock.ts';

/** Pasar repuestos de un almacén a otro y corregir un movimiento mal apuntado. Se monta en /api/almacen. */
export const traslados = new Hono<AppEnv>();

const nadaEnNegativo = (db: D1Database, repuesto: number, almacen: number) =>
  exigir(
    db,
    'COALESCE((SELECT cantidad FROM existencias WHERE repuesto_id = ? AND almacen_id = ?), 0) >= 0',
    repuesto,
    almacen,
  );

traslados.post('/traslados', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postAlmacenTraslados'>(c);
  const [de, a] = [Number(b.de_id), Number(b.a_id)];
  if (de === a) fail(400, 'Elige dos almacenes distintos');
  const r = await estadoRepuesto(db, Number(b.repuesto_id), de, orgDe(u));
  const { results } = await db
    .prepare(
      'SELECT id, nombre, activo, tipo, propietario_id FROM almacenes WHERE id IN (?, ?) AND organizacion_id = ?',
    )
    .bind(de, a, orgDe(u))
    .all<{ id: number; nombre: string; activo: 0 | 1; tipo: string; propietario_id: number | null }>();
  const origen = results.find((x) => x.id === de) ?? fail(400, 'Ese almacén no existe');
  const destino = results.find((x) => x.id === a) ?? fail(400, 'Ese almacén no existe');
  if (!destino.activo) fail(409, 'El almacén de destino está dado de baja');
  // Mover algo de sitio no cambia de quién es.
  if (origen.tipo !== destino.tipo || origen.propietario_id !== destino.propietario_id)
    fail(409, 'Los dos almacenes no son del mismo dueño: un traslado no cambia de quién es el material');
  const cantidad = optionalNumber(b.cantidad, 'Cantidad', 0.001, 1_000_000) ?? fail(400, 'Falta la cantidad');
  if (cantidad > r.enAlmacen) fail(409, `En ${origen.nombre} solo hay ${r.enAlmacen}`);
  const lote_id = await loteQueSale(db, orgDe(u), r, de, b.lote_id, cantidad, false);
  const porQue = await comprobarSitio(db, orgDe(u), a, [{ repuesto_id: r.id, cantidad }], b.sitio_motivo);
  const nota = conMotivo(optionalText(b.comentario, 200), porQue(r.id));
  const pata = (almacen_id: number, n: number, texto: string) =>
    sentenciasMovimiento(db, {
      ...{ repuesto_id: r.id, almacen_id, tipo: 'traslado', cantidad: n, precio: r.precio, usuario_id: u.id },
      lote_id,
      comentario: nota ? `${texto}. ${nota}` : texto,
    });
  await db.batch([
    ...pata(de, -cantidad, `A ${destino.nombre}`),
    ...pata(a, cantidad, `Desde ${origen.nombre}`),
    nadaEnNegativo(db, r.id, de),
  ]);
  return reply<'postAlmacenTraslados'>(c, { ok: true }, 201);
});

/** Deja sin efecto una entrada sin pedido o un ajuste con el movimiento contrario. El original no se toca. */
traslados.post('/movimientos/:id/corregir', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postAlmacenMovimientosByIdCorregir'>(c);
  const motivo = text(b.motivo, 'por qué se corrige', 200);
  const m =
    (await db
      .prepare(
        `SELECT m.id, m.repuesto_id, m.almacen_id, m.tipo, m.cantidad, m.precio, m.pedido_id, m.corrige_id, m.lote_id,
           EXISTS (SELECT 1 FROM movimientos y WHERE y.corrige_id = m.id) AS corregido
         FROM movimientos m JOIN almacenes a ON a.id = m.almacen_id WHERE m.id = ? AND a.organizacion_id = ?`,
      )
      .bind(param(c), orgDe(u))
      .first<{
        id: number;
        repuesto_id: number;
        almacen_id: number;
        tipo: TipoMovimiento;
        cantidad: number;
        precio: number;
        pedido_id: number | null;
        corrige_id: number | null;
        lote_id: number | null;
        corregido: 0 | 1;
      }>()) ?? fail(404, 'Ese movimiento no existe');
  if (m.corregido || m.corrige_id !== null) fail(409, 'Ese movimiento ya está corregido');
  if (m.tipo === 'traslado') fail(409, 'Para deshacer un traslado, haz otro al revés');
  if (!['entrada', 'ajuste'].includes(m.tipo) || m.pedido_id !== null)
    fail(409, 'Lo que viene de una orden o de un pedido se corrige desde allí');
  const r = await estadoRepuesto(db, m.repuesto_id, m.almacen_id, orgDe(u));
  if (r.enAlmacen < m.cantidad) fail(409, `Ya se ha gastado parte: en ese almacén quedan ${r.enAlmacen}`);
  await db.batch([
    ...sentenciasMovimiento(db, {
      ...{ repuesto_id: r.id, almacen_id: m.almacen_id, tipo: m.tipo, cantidad: -m.cantidad, precio: m.precio },
      ...{ usuario_id: u.id, corrige_id: m.id, comentario: motivo, lote_id: m.lote_id },
    }),
    nadaEnNegativo(db, r.id, m.almacen_id),
    ...(m.tipo === 'entrada' && !enPrueba(u)
      ? [
          db
            .prepare('UPDATE repuestos SET precio = ? WHERE id = ?')
            .bind(precioSinEntrada(r.total, r.precio, m.cantidad, m.precio), r.id),
        ]
      : []),
  ]);
  await avisoStockBajo(db, r.id, orgDe(u));
  return reply<'postAlmacenMovimientosByIdCorregir'>(c, { ok: true });
});
