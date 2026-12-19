import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, requirePermiso } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  codigoMaestro,
  flag,
  oneOf,
  optionalDate,
  optionalId,
  optionalNumber,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import { comprobarProveedor } from '../../proveedores/infra/http.ts';
import {
  cantidadAPedir,
  consumoDiario,
  hayQuePedir,
  precioMedio,
  puntoDePedido,
  puntoEfectivo,
} from '../domain/valoracion.ts';
import { estadoRepuesto, sentenciasEntrada, sentenciasMovimiento } from './stock.ts';

type FilaRepuesto = OpResponse<'getAlmacenRepuestos'>[number];

/**
 * Almacén de repuestos: almacenes, artículos con sus existencias, entradas y ajustes de inventario, y pedidos a
 * proveedores. Las salidas a órdenes de trabajo van por /api/ordenes/{id}/materiales. Se monta en /api/almacen.
 */
export const almacen = new Hono<AppEnv>();
almacen.use('*', conPermiso('almacen.ver'));

// ─── Almacenes (tabla maestra) ───

almacen.get('/almacenes', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT a.id, a.codigo, a.nombre, a.ubicacion_id, u.nombre AS ubicacion, a.activo,
       (SELECT COUNT(*) FROM existencias e WHERE e.almacen_id = a.id AND e.cantidad != 0) AS articulos,
       COALESCE((SELECT SUM(e.cantidad * r.precio) FROM existencias e JOIN repuestos r ON r.id = e.repuesto_id
         WHERE e.almacen_id = a.id), 0) AS valor
     FROM almacenes a LEFT JOIN ubicaciones u ON u.id = a.ubicacion_id ORDER BY a.codigo`,
  ).all<OpResponse<'getAlmacenAlmacenes'>[number]>();
  return reply<'getAlmacenAlmacenes'>(c, results);
});

const camposAlmacen = (b: Record<string, unknown>) => ({
  codigo: codigoMaestro(b.codigo),
  nombre: text(b.nombre, 'el nombre', 120),
  ubicacion_id: optionalId(b.ubicacion_id, 'Ubicación'),
  activo: flag(b.activo, true),
});

almacen.post('/almacenes', async (c) => {
  requirePermiso(c, 'maestros.gestionar');
  const f = camposAlmacen(await readOpBody<'postAlmacenAlmacenes'>(c));
  if (await c.env.DB.prepare('SELECT 1 FROM almacenes WHERE codigo = ?').bind(f.codigo).first()) {
    fail(409, `Ya hay un almacén con el código ${f.codigo}`);
  }
  const fila = await c.env.DB.prepare(
    'INSERT INTO almacenes (codigo, nombre, ubicacion_id, activo) VALUES (?, ?, ?, ?) RETURNING id',
  )
    .bind(f.codigo, f.nombre, f.ubicacion_id, f.activo)
    .first<{ id: number }>();
  return reply<'postAlmacenAlmacenes'>(c, { id: fila!.id }, 201);
});

almacen.put('/almacenes/:id', async (c) => {
  requirePermiso(c, 'maestros.gestionar');
  const id = param(c);
  const f = camposAlmacen(await readOpBody<'putAlmacenAlmacenesById'>(c));
  if (await c.env.DB.prepare('SELECT 1 FROM almacenes WHERE codigo = ? AND id != ?').bind(f.codigo, id).first()) {
    fail(409, `Ya hay un almacén con el código ${f.codigo}`);
  }
  const r = await c.env.DB.prepare(
    'UPDATE almacenes SET codigo = ?, nombre = ?, ubicacion_id = ?, activo = ? WHERE id = ?',
  )
    .bind(f.codigo, f.nombre, f.ubicacion_id, f.activo, id)
    .run();
  if (!r.meta.changes) fail(404, 'Ese almacén no existe');
  return reply<'putAlmacenAlmacenesById'>(c, { ok: true });
});

// ─── Repuestos ───

const COLUMNAS_REPUESTO = `r.id, r.codigo, r.descripcion, r.familia, f.nombre AS familia_nombre, r.unidad, r.fabricante,
  r.referencia_fabricante, r.proveedor_id, p.nombre AS proveedor, r.referencia_proveedor, r.precio, r.stock_minimo,
  r.stock_maximo, r.punto_pedido, r.critico, r.notas, r.activo,
  COALESCE((SELECT SUM(e.cantidad) FROM existencias e WHERE e.repuesto_id = r.id), 0) AS existencias,
  COALESCE((SELECT SUM(MAX(0, x.cantidad - COALESCE((SELECT SUM(-m.cantidad) FROM movimientos m
      WHERE m.orden_id = x.orden_id AND m.repuesto_id = x.repuesto_id), 0)))
    FROM orden_reservas x JOIN ordenes o ON o.id = x.orden_id
    WHERE x.repuesto_id = r.id AND o.estado IN ('pendiente', 'asignada', 'en_curso', 'en_espera')), 0) AS reservado`;
const DESDE_REPUESTO = `FROM repuestos r LEFT JOIN familias_repuesto f ON f.codigo = r.familia
  LEFT JOIN proveedores p ON p.id = r.proveedor_id`;

type FilaBase = Omit<FilaRepuesto, 'punto_efectivo' | 'a_pedir' | 'cantidad_sugerida' | 'valor'>;

/** Para pedir cuenta lo disponible: las existencias menos lo reservado para órdenes abiertas y aún no sacado. */
const completar = (r: FilaBase): FilaRepuesto => {
  const disponible = { ...r, existencias: r.existencias - r.reservado };
  return {
    ...r,
    punto_efectivo: puntoEfectivo(r),
    a_pedir: hayQuePedir(disponible),
    cantidad_sugerida: cantidadAPedir(disponible),
    valor: Math.round(r.existencias * r.precio * 100) / 100,
  };
};

almacen.get('/repuestos', async (c) => {
  const activoId = Number(c.req.query('activo_id')) || null;
  const { results } = await c.env.DB.prepare(
    `SELECT ${COLUMNAS_REPUESTO} ${DESDE_REPUESTO}
     WHERE (? IS NULL OR r.id IN (SELECT repuesto_id FROM repuestos_activos WHERE activo_id = ?))
     ORDER BY r.codigo`,
  )
    .bind(activoId, activoId)
    .all<FilaBase>();
  const filas = results.map(completar);
  return reply<'getAlmacenRepuestos'>(c, c.req.query('a_pedir') === '1' ? filas.filter((r) => r.a_pedir) : filas);
});

/** Un repuesto con sus existencias por almacén, sus movimientos, en qué máquinas va y su consumo. */
almacen.get('/repuestos/:id', async (c) => {
  const id = param(c);
  const db = c.env.DB;
  const r =
    (await db
      .prepare(`SELECT ${COLUMNAS_REPUESTO}, p.plazo_entrega_dias ${DESDE_REPUESTO} WHERE r.id = ?`)
      .bind(id)
      .first<FilaBase & { plazo_entrega_dias: number | null }>()) ?? fail(404, 'Ese repuesto no existe');
  const [existencias, movimientos, maquinas, consumo] = await Promise.all([
    db
      .prepare(
        `SELECT a.id AS almacen_id, a.codigo AS almacen_codigo, a.nombre AS almacen, COALESCE(e.cantidad, 0) AS cantidad,
           COALESCE(e.hueco, '') AS hueco
         FROM almacenes a LEFT JOIN existencias e ON e.almacen_id = a.id AND e.repuesto_id = ?
         WHERE a.activo = 1 OR e.cantidad != 0 ORDER BY a.codigo`,
      )
      .bind(id)
      .all<OpResponse<'getAlmacenRepuestosById'>['por_almacen'][number]>(),
    listarMovimientos(db, { repuestoId: id }),
    db
      .prepare(
        `SELECT a.id AS activo_id, a.codigo, a.nombre, ra.cantidad FROM repuestos_activos ra
         JOIN activos a ON a.id = ra.activo_id WHERE ra.repuesto_id = ? ORDER BY a.codigo`,
      )
      .bind(id)
      .all<OpResponse<'getAlmacenRepuestosById'>['maquinas'][number]>(),
    db
      .prepare(
        `SELECT COALESCE(SUM(-cantidad), 0) AS salidas FROM movimientos
         WHERE repuesto_id = ? AND tipo IN ('salida', 'devolucion') AND creado >= datetime('now', '-365 days')`,
      )
      .bind(id)
      .first<{ salidas: number }>(),
  ]);
  const { plazo_entrega_dias, ...base } = r;
  const diario = consumoDiario(consumo!.salidas);
  return reply<'getAlmacenRepuestosById'>(c, {
    ...completar(base),
    por_almacen: existencias.results,
    movimientos,
    maquinas: maquinas.results,
    consumo_12_meses: consumo!.salidas,
    plazo_entrega_dias,
    punto_pedido_sugerido:
      plazo_entrega_dias !== null && diario > 0 ? puntoDePedido(diario, plazo_entrega_dias, r.stock_minimo) : null,
  });
});

export async function camposRepuesto(db: D1Database, b: Record<string, unknown>) {
  const familia = optionalText(b.familia, 20) || null;
  if (familia && !(await db.prepare('SELECT 1 FROM familias_repuesto WHERE codigo = ?').bind(familia).first())) {
    fail(400, 'Esa familia no existe');
  }
  const proveedor_id = optionalId(b.proveedor_id, 'Proveedor');
  await comprobarProveedor(db, proveedor_id);
  const stock_minimo = optionalNumber(b.stock_minimo, 'Stock mínimo', 0, 1_000_000) ?? 0;
  const stock_maximo = optionalNumber(b.stock_maximo, 'Stock máximo', 0, 1_000_000);
  if (stock_maximo !== null && stock_maximo < stock_minimo)
    fail(400, 'El stock máximo no puede ser menor que el mínimo');
  return {
    codigo: codigoMaestro(b.codigo, 40),
    descripcion: text(b.descripcion, 'la descripción', 200),
    familia,
    unidad: optionalText(b.unidad, 12) || 'ud',
    fabricante: optionalText(b.fabricante, 120),
    referencia_fabricante: optionalText(b.referencia_fabricante, 80),
    proveedor_id,
    referencia_proveedor: optionalText(b.referencia_proveedor, 80),
    stock_minimo,
    stock_maximo,
    punto_pedido: optionalNumber(b.punto_pedido, 'Punto de pedido', 0, 1_000_000),
    critico: flag(b.critico, false),
    notas: optionalText(b.notas, 2000),
    activo: flag(b.activo, true),
  };
}

/** La misma pieza no se da de alta dos veces: la referencia del fabricante no se repite (sin mayúsculas). */
async function referenciaLibre(
  db: D1Database,
  f: { fabricante: string; referencia_fabricante: string },
  id = 0,
): Promise<void> {
  if (!f.referencia_fabricante) return;
  const otro = await db
    .prepare(
      `SELECT codigo FROM repuestos WHERE id != ? AND lower(fabricante) = lower(?)
         AND lower(referencia_fabricante) = lower(?)`,
    )
    .bind(id, f.fabricante, f.referencia_fabricante)
    .first<{ codigo: string }>();
  if (otro) fail(409, `Esa referencia del fabricante ya está dada de alta en el repuesto ${otro.codigo}`);
}

export const CAMPOS_REPUESTO = [
  'codigo',
  'descripcion',
  'familia',
  'unidad',
  'fabricante',
  'referencia_fabricante',
  'proveedor_id',
  'referencia_proveedor',
  'stock_minimo',
  'stock_maximo',
  'punto_pedido',
  'critico',
  'notas',
  'activo',
] as const;

almacen.post('/repuestos', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const b = await readOpBody<'postAlmacenRepuestos'>(c);
  const f = await camposRepuesto(c.env.DB, b);
  if (await c.env.DB.prepare('SELECT 1 FROM repuestos WHERE codigo = ?').bind(f.codigo).first()) {
    fail(409, `Ya hay un repuesto con el código ${f.codigo}`);
  }
  await referenciaLibre(c.env.DB, f);
  const precio = optionalNumber(b.precio, 'Precio', 0, 1_000_000) ?? 0;
  const fila = await c.env.DB.prepare(
    `INSERT INTO repuestos (${CAMPOS_REPUESTO.join(', ')}, precio) VALUES (${CAMPOS_REPUESTO.map(() => '?').join(', ')}, ?) RETURNING id`,
  )
    .bind(...CAMPOS_REPUESTO.map((k) => f[k]), precio)
    .first<{ id: number }>();
  return reply<'postAlmacenRepuestos'>(c, { id: fila!.id }, 201);
});

/** El precio medio no se cambia aquí: lo calculan las entradas. */
almacen.put('/repuestos/:id', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const id = param(c);
  const f = await camposRepuesto(c.env.DB, await readOpBody<'putAlmacenRepuestosById'>(c));
  if (await c.env.DB.prepare('SELECT 1 FROM repuestos WHERE codigo = ? AND id != ?').bind(f.codigo, id).first()) {
    fail(409, `Ya hay un repuesto con el código ${f.codigo}`);
  }
  await referenciaLibre(c.env.DB, f, id);
  const r = await c.env.DB.prepare(
    `UPDATE repuestos SET ${CAMPOS_REPUESTO.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`,
  )
    .bind(...CAMPOS_REPUESTO.map((k) => f[k]), id)
    .run();
  if (!r.meta.changes) fail(404, 'Ese repuesto no existe');
  return reply<'putAlmacenRepuestosById'>(c, { ok: true });
});

/** La lista de máquinas en las que va el repuesto (sustituye a la anterior). */
almacen.put('/repuestos/:id/maquinas', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const id = param(c);
  const db = c.env.DB;
  if (!(await db.prepare('SELECT 1 FROM repuestos WHERE id = ?').bind(id).first())) fail(404, 'Ese repuesto no existe');
  const b = await readOpBody<'putAlmacenRepuestosByIdMaquinas'>(c);
  if (!Array.isArray(b.maquinas)) fail(400, 'Falta la lista de máquinas');
  const filas = b.maquinas.map((m) => ({
    activo_id: optionalId(m?.activo_id, 'Máquina') ?? fail(400, 'Falta la máquina'),
    cantidad: optionalNumber(m?.cantidad, 'Cantidad', 0.001, 100_000) ?? 1,
  }));
  for (const m of filas) {
    if (!(await db.prepare('SELECT 1 FROM activos WHERE id = ?').bind(m.activo_id).first())) {
      fail(400, 'Esa máquina no existe');
    }
  }
  await db.batch([
    db.prepare('DELETE FROM repuestos_activos WHERE repuesto_id = ?').bind(id),
    ...filas.map((m) =>
      db
        .prepare(
          `INSERT INTO repuestos_activos (repuesto_id, activo_id, cantidad) VALUES (?, ?, ?)
           ON CONFLICT (repuesto_id, activo_id) DO UPDATE SET cantidad = excluded.cantidad`,
        )
        .bind(id, m.activo_id, m.cantidad),
    ),
  ]);
  return reply<'putAlmacenRepuestosByIdMaquinas'>(c, { ok: true });
});

// ─── Movimientos ───

type FilaMovimiento = OpResponse<'getAlmacenMovimientos'>[number];

async function listarMovimientos(
  db: D1Database,
  f: { repuestoId?: number; ordenId?: number },
): Promise<FilaMovimiento[]> {
  const { results } = await db
    .prepare(
      `SELECT m.id, m.creado, m.tipo, m.cantidad, m.precio, m.repuesto_id, r.codigo AS repuesto_codigo,
         r.descripcion AS repuesto, r.unidad, m.almacen_id, a.codigo AS almacen, m.orden_id, m.pedido_id,
         u.nombre AS usuario, m.comentario
       FROM movimientos m JOIN repuestos r ON r.id = m.repuesto_id JOIN almacenes a ON a.id = m.almacen_id
       LEFT JOIN usuarios u ON u.id = m.usuario_id
       WHERE (? IS NULL OR m.repuesto_id = ?) AND (? IS NULL OR m.orden_id = ?)
       ORDER BY m.id DESC LIMIT 300`,
    )
    .bind(f.repuestoId ?? null, f.repuestoId ?? null, f.ordenId ?? null, f.ordenId ?? null)
    .all<FilaMovimiento>();
  return results;
}

almacen.get('/movimientos', async (c) =>
  reply<'getAlmacenMovimientos'>(
    c,
    await listarMovimientos(c.env.DB, {
      repuestoId: Number(c.req.query('repuesto_id')) || undefined,
      ordenId: Number(c.req.query('orden_id')) || undefined,
    }),
  ),
);

/**
 * Entrada sin pedido (compra al contado, material que aparece) o ajuste de inventario. En el ajuste, `cantidad` es lo
 * que se ha contado en ese almacén: se apunta la diferencia con lo que decía el programa.
 */
almacen.post('/movimientos', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const b = await readOpBody<'postAlmacenMovimientos'>(c);
  const tipo = oneOf(b.tipo, ['entrada', 'ajuste'] as const, 'Tipo de movimiento');
  const r = await estadoRepuesto(db, Number(b.repuesto_id), Number(b.almacen_id));
  const comentario = optionalText(b.comentario, 300);
  const base = { almacen_id: Number(b.almacen_id), usuario_id: c.get('user').id, comentario };
  if (tipo === 'entrada') {
    const cantidad = optionalNumber(b.cantidad, 'Cantidad', 0.001, 1_000_000) ?? fail(400, 'Falta la cantidad');
    const precio = optionalNumber(b.precio, 'Precio', 0, 1_000_000) ?? r.precio;
    await db.batch(sentenciasEntrada(db, r, { ...base, cantidad, precio }));
  } else {
    const contado = optionalNumber(b.cantidad, 'Cantidad contada', 0, 1_000_000) ?? fail(400, 'Falta la cantidad');
    const diferencia = Math.round((contado - r.enAlmacen) * 10_000) / 10_000;
    if (diferencia === 0) fail(400, 'Lo contado coincide con lo que había: no hay nada que ajustar');
    await db.batch(
      sentenciasMovimiento(db, { ...base, repuesto_id: r.id, tipo: 'ajuste', cantidad: diferencia, precio: r.precio }),
    );
  }
  const hueco = optionalText(b.hueco, 40);
  if (hueco) {
    await db
      .prepare('UPDATE existencias SET hueco = ? WHERE repuesto_id = ? AND almacen_id = ?')
      .bind(hueco, r.id, base.almacen_id)
      .run();
  }
  return reply<'postAlmacenMovimientos'>(c, { ok: true }, 201);
});

// ─── Pedidos a proveedores ───

type Pedido = OpResponse<'getAlmacenPedidosById'>;

const COLUMNAS_PEDIDO = `x.id, x.proveedor_id, p.nombre AS proveedor, x.estado, x.referencia, x.fecha_pedido,
  x.fecha_prevista, x.fecha_recepcion, x.incidencia, x.notas, x.creado, u.nombre AS creado_por,
  COALESCE((SELECT SUM(l.cantidad * l.precio) FROM pedido_lineas l WHERE l.pedido_id = x.id), 0) AS importe`;
const DESDE_PEDIDO = `FROM pedidos x JOIN proveedores p ON p.id = x.proveedor_id
  LEFT JOIN usuarios u ON u.id = x.creado_por`;

almacen.get('/pedidos', async (c) => {
  const proveedorId = Number(c.req.query('proveedor_id')) || null;
  const { results } = await c.env.DB.prepare(
    `SELECT ${COLUMNAS_PEDIDO} ${DESDE_PEDIDO} WHERE (? IS NULL OR x.proveedor_id = ?) ORDER BY x.id DESC LIMIT 300`,
  )
    .bind(proveedorId, proveedorId)
    .all<OpResponse<'getAlmacenPedidos'>[number]>();
  return reply<'getAlmacenPedidos'>(c, results);
});

async function buscarPedido(db: D1Database, id: number): Promise<Pedido> {
  const p =
    (await db
      .prepare(`SELECT ${COLUMNAS_PEDIDO} ${DESDE_PEDIDO} WHERE x.id = ?`)
      .bind(id)
      .first<Omit<Pedido, 'lineas'>>()) ?? fail(404, 'Ese pedido no existe');
  const { results } = await db
    .prepare(
      `SELECT l.id, l.repuesto_id, r.codigo AS repuesto_codigo, r.descripcion AS repuesto, r.unidad, l.cantidad,
         l.precio, l.recibida
       FROM pedido_lineas l JOIN repuestos r ON r.id = l.repuesto_id WHERE l.pedido_id = ? ORDER BY l.id`,
    )
    .bind(id)
    .all<Pedido['lineas'][number]>();
  return { ...p, lineas: results };
}

almacen.get('/pedidos/:id', async (c) => reply<'getAlmacenPedidosById'>(c, await buscarPedido(c.env.DB, param(c))));

/** Un pedido nuevo, en borrador. */
almacen.post('/pedidos', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const b = await readOpBody<'postAlmacenPedidos'>(c);
  const proveedorId = optionalId(b.proveedor_id, 'Proveedor') ?? fail(400, 'Elige el proveedor');
  await comprobarProveedor(db, proveedorId);
  if (!Array.isArray(b.lineas) || !b.lineas.length) fail(400, 'El pedido no tiene líneas');
  const lineas = b.lineas.map((l) => ({
    repuesto_id: optionalId(l?.repuesto_id, 'Repuesto') ?? fail(400, 'Falta el repuesto de una línea'),
    cantidad: optionalNumber(l?.cantidad, 'Cantidad', 0.001, 1_000_000) ?? fail(400, 'Falta la cantidad de una línea'),
    precio: optionalNumber(l?.precio, 'Precio', 0, 1_000_000),
  }));
  const precios = new Map<number, number>();
  for (const l of lineas) {
    const r =
      (await db.prepare('SELECT precio FROM repuestos WHERE id = ?').bind(l.repuesto_id).first<{ precio: number }>()) ??
      fail(400, 'Ese repuesto no existe');
    precios.set(l.repuesto_id, r.precio);
  }
  const pedido = await db
    .prepare(
      `INSERT INTO pedidos (proveedor_id, referencia, fecha_prevista, notas, creado_por) VALUES (?, ?, ?, ?, ?)
       RETURNING id`,
    )
    .bind(
      proveedorId,
      optionalText(b.referencia, 60),
      optionalDate(b.fecha_prevista, 'Fecha prevista'),
      optionalText(b.notas, 2000),
      c.get('user').id,
    )
    .first<{ id: number }>();
  await db.batch(
    lineas.map((l) =>
      db
        .prepare('INSERT INTO pedido_lineas (pedido_id, repuesto_id, cantidad, precio) VALUES (?, ?, ?, ?)')
        .bind(pedido!.id, l.repuesto_id, l.cantidad, l.precio ?? precios.get(l.repuesto_id)!),
    ),
  );
  return reply<'postAlmacenPedidos'>(c, { id: pedido!.id }, 201);
});

/**
 * Ciclo del pedido: borrador ──enviar──▶ pedido ──(recepción)──▶ parcial ▶ recibido. Se cancela si no ha llegado nada.
 * Al enviar se apunta la fecha de pedido y, si no la tiene, la prevista con el plazo pactado del proveedor.
 */
almacen.post('/pedidos/:id/acciones', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const p = await buscarPedido(db, param(c));
  const b = await readOpBody<'postAlmacenPedidosByIdAcciones'>(c);
  const accion = oneOf(b.accion, ['enviar', 'cancelar'] as const, 'Acción');
  const hoy = optionalDate(b.fecha, 'Fecha') ?? new Date().toISOString().slice(0, 10);
  if (accion === 'enviar') {
    if (p.estado !== 'borrador') fail(409, 'Solo se envían los pedidos en borrador');
    await db
      .prepare(
        `UPDATE pedidos SET estado = 'pedido', fecha_pedido = ?, fecha_prevista = COALESCE(fecha_prevista,
           (SELECT date(?, '+' || plazo_entrega_dias || ' days') FROM proveedores WHERE id = pedidos.proveedor_id))
         WHERE id = ?`,
      )
      .bind(hoy, hoy, p.id)
      .run();
  } else {
    if (!['borrador', 'pedido'].includes(p.estado)) fail(409, 'Solo se cancela un pedido del que no ha llegado nada');
    await db.prepare("UPDATE pedidos SET estado = 'cancelado' WHERE id = ?").bind(p.id).run();
  }
  return reply<'postAlmacenPedidosByIdAcciones'>(c, { ok: true });
});

/** Lo que ha llegado: entra en el almacén elegido (con su precio en el precio medio) y se apunta en cada línea. */
almacen.post('/pedidos/:id/recepcion', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const p = await buscarPedido(db, param(c));
  if (!['pedido', 'parcial'].includes(p.estado)) fail(409, 'Solo se recibe un pedido enviado');
  const b = await readOpBody<'postAlmacenPedidosByIdRecepcion'>(c);
  const almacenId = optionalId(b.almacen_id, 'Almacén') ?? fail(400, 'Elige el almacén');
  if (!Array.isArray(b.lineas)) fail(400, 'Faltan las líneas recibidas');
  const fecha = optionalDate(b.fecha, 'Fecha de recepción') ?? new Date().toISOString().slice(0, 10);
  const stmts: D1PreparedStatement[] = [];
  const estados = new Map<number, Awaited<ReturnType<typeof estadoRepuesto>>>();
  const recibidas = new Map(p.lineas.map((l) => [l.id, l.recibida]));
  for (const r of b.lineas) {
    const linea = p.lineas.find((l) => l.id === Number(r?.linea_id)) ?? fail(400, 'Esa línea no es de este pedido');
    const cantidad = optionalNumber(r?.cantidad, 'Cantidad recibida', 0, 1_000_000) ?? 0;
    if (!cantidad) continue;
    // Con varias líneas del mismo repuesto, el precio medio se va encadenando.
    const e = estados.get(linea.repuesto_id) ?? (await estadoRepuesto(db, linea.repuesto_id, almacenId));
    stmts.push(
      ...sentenciasEntrada(db, e, {
        almacen_id: almacenId,
        cantidad,
        precio: linea.precio,
        pedido_id: p.id,
        usuario_id: c.get('user').id,
        comentario: `Pedido ${p.referencia || p.id}`,
      }),
      db.prepare('UPDATE pedido_lineas SET recibida = round(recibida + ?, 4) WHERE id = ?').bind(cantidad, linea.id),
    );
    estados.set(linea.repuesto_id, {
      ...e,
      precio: precioMedio(e.total, e.precio, cantidad, linea.precio),
      total: e.total + cantidad,
    });
    recibidas.set(linea.id, (recibidas.get(linea.id) ?? 0) + cantidad);
  }
  if (!stmts.length) fail(400, 'No has indicado nada recibido');
  const completo = p.lineas.every((l) => (recibidas.get(l.id) ?? 0) >= l.cantidad);
  const incidencia = optionalText(b.incidencia, 500);
  stmts.push(
    db
      .prepare(
        `UPDATE pedidos SET estado = ?, fecha_recepcion = ?,
           incidencia = CASE WHEN ? = '' THEN incidencia ELSE trim(incidencia || ' ' || ?) END WHERE id = ?`,
      )
      .bind(completo ? 'recibido' : 'parcial', fecha, incidencia, incidencia, p.id),
  );
  await db.batch(stmts);
  return reply<'postAlmacenPedidosByIdRecepcion'>(c, { ok: true, estado: completo ? 'recibido' : 'parcial' });
});
