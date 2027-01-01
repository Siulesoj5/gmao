import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  isoDate,
  nowStamp,
  oneOf,
  optionalDate,
  optionalNumber,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import { apuntar, encargando, proveedorDe } from './comun.ts';

/** Lo que el proveedor trae o se lleva en una orden. No mueve el almacén. Se monta en /api/ordenes. */
export const materiales = new Hono<AppEnv>();

type Material = OpResponse<'getOrdenesByIdServicios'>['materiales'][number];

/** Por qué, según lo que pasa con ello. */
const MOTIVOS = {
  pone: ['incluido', 'aparte'],
  deja: ['prestado'],
  se_lleva: ['reparar', 'garantia', 'prestado'],
  retira: ['residuo', 'devolucion'],
} as const;
const VUELVE = ['deja', 'se_lleva'];

export const materialesDe = (db: D1Database, orden: number): Promise<Material[]> =>
  db
    .prepare(
      `SELECT x.id, p.nombre AS proveedor, x.que, x.concepto, x.cantidad, x.unidad, x.referencia, x.lote, x.motivo,
         x.antes_de, x.vuelto, x.como, x.creado, q.nombre AS creado_por
       FROM orden_materiales_proveedor x JOIN proveedores p ON p.id = x.proveedor_id
       LEFT JOIN usuarios q ON q.id = x.creado_por WHERE x.orden_id = ? ORDER BY x.id DESC`,
    )
    .bind(orden)
    .all<Material>()
    .then((r) => r.results);

materiales.post('/:id/materiales-proveedor', async (c) => {
  const o = await encargando(c, false);
  if (o.estado === 'cerrada' || o.estado === 'cancelada') fail(409, 'La orden ya está cerrada');
  const db = c.env.DB;
  const proveedor = await proveedorDe(db, o.id);
  const b = await readOpBody<'postOrdenesByIdMaterialesProveedor'>(c);
  const que = oneOf(b.que, ['pone', 'deja', 'se_lleva', 'retira'] as const, 'Qué pasa con ello');
  const motivo = oneOf<string>(b.motivo, MOTIVOS[que], 'Por qué');
  const concepto = text(b.concepto, 'qué es', 200);
  const cantidad = optionalNumber(b.cantidad, 'Cantidad', 0.001, 1_000_000) ?? fail(400, 'Falta la cantidad');
  const unidad = optionalText(b.unidad, 20) || 'ud';
  const antes = VUELVE.includes(que) ? optionalDate(b.antes_de, 'Cuándo vuelve') : null;
  if (que === 'se_lleva' && !antes) fail(400, 'Di para cuándo tiene que volver');
  const TEXTO = { pone: 'pone', deja: 'deja aquí', se_lleva: 'se lleva', retira: 'retira' } as const;
  await db.batch([
    db
      .prepare(
        `INSERT INTO orden_materiales_proveedor (orden_id, proveedor_id, que, concepto, cantidad, unidad, referencia, lote,
           motivo, antes_de, creado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        ...[o.id, proveedor, que, concepto, cantidad, unidad, optionalText(b.referencia, 80), optionalText(b.lote, 80)],
        ...[motivo, antes, c.get('user').id],
      ),
    apuntar(c, o, `El proveedor ${TEXTO[que]}: ${concepto}, ${cantidad} ${unidad}`),
  ]);
  return reply<'postOrdenesByIdMaterialesProveedor'>(c, { ok: true }, 201);
});

/** Ha vuelto a su dueño. Se puede apuntar aunque la orden ya esté cerrada: las piezas vuelven cuando vuelven. */
materiales.post('/:id/materiales-proveedor/:material/vuelta', async (c) => {
  const o = await encargando(c, false);
  const db = c.env.DB;
  const x =
    (await db
      .prepare('SELECT id, que, concepto, vuelto, creado FROM orden_materiales_proveedor WHERE id = ? AND orden_id = ?')
      .bind(param(c, 'material'), o.id)
      .first<{ id: number; que: string; concepto: string; vuelto: string | null; creado: string }>()) ??
    fail(404, 'Eso no está en esta orden');
  if (!VUELVE.includes(x.que)) fail(409, 'Eso no tiene que volver');
  if (x.vuelto) fail(409, 'Ya ha vuelto');
  const b = await readOpBody<'postOrdenesByIdMaterialesProveedorByMaterialVuelta'>(c);
  const dia = isoDate(b.dia) ?? fail(400, 'Falta el día');
  if (dia > sumarDias(nowStamp().slice(0, 10), 1)) fail(400, 'Ese día todavía no ha llegado');
  await db.batch([
    exigir(db, 'EXISTS (SELECT 1 FROM orden_materiales_proveedor WHERE id = ? AND vuelto IS NULL)', x.id),
    db
      .prepare('UPDATE orden_materiales_proveedor SET vuelto = ?, como = ? WHERE id = ?')
      .bind(dia, text(b.como, 'cómo ha vuelto', 300), x.id),
    apuntar(c, o, `${x.que === 'deja' ? 'El proveedor ha recogido lo suyo' : 'Ha vuelto'}: ${x.concepto}`),
  ]);
  return reply<'postOrdenesByIdMaterialesProveedorByMaterialVuelta'>(c, { ok: true });
});
