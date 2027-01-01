import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { isoDate, nowStamp, optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import type { SessionUser } from '../../../shared/user.ts';

/**
 * Lo que cobra el proveedor por una orden ya terminada: muchas veces la factura llega semanas después. Se monta en
 * /api/costes.
 */
export const facturas = new Hono<AppEnv>();

const TERMINADAS = ['terminada', 'cerrada'];

const ordenDe = async (db: D1Database, id: number, u: SessionUser) =>
  (await db
    .prepare(
      `SELECT o.id, o.estado, o.ejecucion, o.proveedor_id, o.coste_externo, o.factura_pendiente, v.nombre AS proveedor
       FROM ordenes o JOIN activos a ON a.id = o.activo_id LEFT JOIN proveedores v ON v.id = o.proveedor_id
       WHERE o.id = ? AND ${filtroActivos(u)}`,
    )
    .bind(id)
    .first<{
      id: number;
      estado: string;
      ejecucion: 'interna' | 'externa' | 'mixta';
      proveedor_id: number | null;
      coste_externo: number | null;
      factura_pendiente: number;
      proveedor: string | null;
    }>()) ?? fail(404, 'Esa orden no existe');

facturas.get('/ordenes/:id/facturas', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const o = await ordenDe(db, param(c), u);
  const { results } = await db
    .prepare(
      `SELECT x.id, x.documento, x.fecha, x.importe, x.antes, x.motivo, x.creado, p.nombre AS creado_por
       FROM orden_facturas x LEFT JOIN usuarios p ON p.id = x.creado_por WHERE x.orden_id = ? ORDER BY x.id DESC`,
    )
    .bind(o.id)
    .all<OpResponse<'getCostesOrdenesByIdFacturas'>['facturas'][number]>();
  const externa = o.proveedor_id !== null && o.ejecucion !== 'interna' && TERMINADAS.includes(o.estado);
  return reply<'getCostesOrdenesByIdFacturas'>(c, {
    ...{ externa, proveedor: o.proveedor, importe: o.coste_externo, pendiente: Boolean(o.factura_pendiente) },
    ...{ puede: externa && tiene(u, 'costes.gestionar'), facturas: results },
  });
});

facturas.post('/ordenes/:id/facturas', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const o = await ordenDe(db, param(c), u);
  if (!TERMINADAS.includes(o.estado)) fail(409, 'La orden no está terminada');
  if (o.proveedor_id === null || o.ejecucion === 'interna') fail(409, 'Esta orden no la hizo un proveedor');
  const b = await readOpBody<'postCostesOrdenesByIdFacturas'>(c);
  const importe = optionalNumber(b.importe, 'Importe', 0, 10_000_000) ?? fail(400, 'Falta el importe');
  const documento = text(b.documento, 'el número de la factura', 80);
  const fecha = isoDate(b.fecha) ?? fail(400, 'Falta la fecha de la factura');
  if (fecha > nowStamp().slice(0, 10)) fail(400, 'La fecha no puede ser de un día que no ha llegado');
  // Cambiar un importe que ya se daba por bueno hay que explicarlo; poner el que faltaba, no.
  const corrige = !o.factura_pendiente && o.coste_externo !== null;
  const motivo = corrige
    ? text(b.motivo, 'por qué cambia lo que ya estaba apuntado', 300)
    : optionalText(b.motivo, 300);
  const r = await db.batch([
    exigir(
      db,
      '(SELECT coste_externo IS ? AND factura_pendiente = ? FROM ordenes WHERE id = ?)',
      ...[o.coste_externo, o.factura_pendiente, o.id],
    ),
    db
      .prepare(
        `INSERT INTO orden_facturas (orden_id, documento, fecha, importe, antes, motivo, creado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(o.id, documento, fecha, Math.round(importe * 100) / 100, o.coste_externo, motivo, u.id),
    db
      .prepare('UPDATE ordenes SET coste_externo = ?, factura_pendiente = 0 WHERE id = ?')
      .bind(Math.round(importe * 100) / 100, o.id),
    auditar(c, { accion: 'costes.factura', modulo: 'costes', objeto: `orden:${o.id}`, detalle: documento, motivo }),
  ]);
  return reply<'postCostesOrdenesByIdFacturas'>(c, { id: r[1]!.meta.last_row_id }, 201);
});
