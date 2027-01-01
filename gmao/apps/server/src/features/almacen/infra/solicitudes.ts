import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { oneOf, optionalDate, optionalId, optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { ajustesDe } from '../../organizaciones/infra/ajustes.ts';
import { importeDe, permisoParaDecidir, porPedir, puedeDecidir, situacion } from '../domain/solicitudes.ts';

/**
 * Solicitudes de compra: quien necesita algo lo pide, otra persona decide cuánto se compra y de lo aprobado salen los
 * pedidos. Se monta en /api/almacen.
 */
export const solicitudes = new Hono<AppEnv>();

type Fila = Omit<OpResponse<'getAlmacenSolicitudes'>[number], 'situacion'> & {
  aprobada: number;
  pedida: number;
  recibida: number;
};
type Detalle = OpResponse<'getAlmacenSolicitudesById'>;

/** De una línea de solicitud `l`, lo que está en pedidos sin cancelar y lo que ha llegado y se ha quedado. */
const EN_PEDIDOS = (que: string) =>
  `COALESCE((SELECT SUM(${que}) FROM pedido_lineas pl JOIN pedidos pd ON pd.id = pl.pedido_id
     WHERE pl.solicitud_linea_id = l.id AND pd.estado <> 'cancelado'), 0)`;
const PEDIDA = EN_PEDIDOS('pl.cantidad');
const RECIBIDA = EN_PEDIDOS(`pl.recibida - pl.devuelta - COALESCE((SELECT SUM(rv.cantidad) FROM revisiones_entrada rv
  WHERE rv.pedido_linea_id = pl.id AND rv.decidido IS NULL), 0)`);
const SUMA = (que: string) =>
  `COALESCE((SELECT SUM(${que}) FROM solicitud_compra_lineas l WHERE l.solicitud_id = x.id), 0)`;

const COLUMNAS = `x.id, x.estado, x.motivo, x.para_cuando, x.orden_id, x.creado, x.creado_por AS creado_por_id,
  p.nombre AS creado_por, round(${SUMA('COALESCE(l.aprobada, l.cantidad) * l.precio')}, 2) AS importe,
  (SELECT COUNT(*) FROM solicitud_compra_lineas l WHERE l.solicitud_id = x.id) AS lineas_total,
  COALESCE((SELECT group_concat(n, ', ') FROM (SELECT COALESCE(r.descripcion, l.descripcion) AS n
    FROM solicitud_compra_lineas l LEFT JOIN repuestos r ON r.id = l.repuesto_id
    WHERE l.solicitud_id = x.id ORDER BY l.id LIMIT 2)), '') AS resumen,
  (SELECT COUNT(*) FROM ofertas_material f WHERE f.solicitud_id = x.id AND f.estado <> 'sustituida') AS ofertas_pedidas,
  (SELECT COUNT(*) FROM ofertas_material f WHERE f.solicitud_id = x.id AND f.estado = 'recibida') AS ofertas_recibidas,
  ${SUMA('l.aprobada')} AS aprobada, ${SUMA(PEDIDA)} AS pedida,
  ${SUMA(`MIN(COALESCE(l.aprobada, 0), ${RECIBIDA})`)} AS recibida`;
const DESDE = 'solicitudes_compra x LEFT JOIN usuarios p ON p.id = x.creado_por';

const conSituacion = ({ aprobada, pedida, recibida, ...x }: Fila): OpResponse<'getAlmacenSolicitudes'>[number] => ({
  ...x,
  situacion: situacion({ estado: x.estado, aprobada, pedida, recibida }),
});

export const umbralDe = async (db: D1Database, org: number) =>
  Number((await ajustesDe(db, org)).umbral_aprobacion_compra) || 0;

export async function buscarSolicitud(c: Context<AppEnv>): Promise<Detalle> {
  const db = c.env.DB;
  const u = c.get('user');
  const fila =
    (await db
      .prepare(`SELECT ${COLUMNAS} FROM ${DESDE} WHERE x.id = ? AND x.organizacion_id = ?`)
      .bind(param(c), orgDe(u))
      .first<Fila>()) ?? fail(404, 'Esa solicitud no existe');
  const [lineas, pasos, umbral] = await Promise.all([
    db
      .prepare(
        `SELECT l.id, l.repuesto_id, r.codigo, COALESCE(r.descripcion, l.descripcion) AS descripcion,
           COALESCE(r.unidad, 'ud') AS unidad, l.cantidad, l.precio, l.aprobada, ${PEDIDA} AS pedida,
           ${RECIBIDA} AS recibida, r.proveedor_id
         FROM solicitud_compra_lineas l LEFT JOIN repuestos r ON r.id = l.repuesto_id
         WHERE l.solicitud_id = ? ORDER BY l.id`,
      )
      .bind(fila.id)
      .all<Omit<Detalle['lineas'][number], 'por_pedir'>>(),
    db
      .prepare(
        `SELECT z.paso, z.importe, z.comentario, u.nombre AS usuario, z.creado
         FROM solicitud_compra_pasos z LEFT JOIN usuarios u ON u.id = z.usuario_id
         WHERE z.solicitud_id = ? ORDER BY z.id`,
      )
      .bind(fila.id)
      .all<Detalle['pasos'][number]>(),
    umbralDe(db, orgDe(u)),
  ]);
  const { results: pedidos } = await db
    .prepare(
      `SELECT DISTINCT pd.id, pv.nombre AS proveedor, pd.estado FROM pedido_lineas pl
         JOIN pedidos pd ON pd.id = pl.pedido_id JOIN proveedores pv ON pv.id = pd.proveedor_id
         JOIN solicitud_compra_lineas l ON l.id = pl.solicitud_linea_id
       WHERE l.solicitud_id = ? ORDER BY pd.id`,
    )
    .bind(fila.id)
    .all<Detalle['pedidos'][number]>();
  const mia = fila.creado_por_id === u.id;
  const mando = mia || tiene(u, 'almacen.gestionar');
  return {
    ...conSituacion(fila),
    lineas: lineas.results.map((l) => ({ ...l, por_pedir: fila.estado === 'aprobada' ? porPedir(l) : 0 })),
    pasos: pasos.results,
    pedidos,
    puede_decidir:
      fila.estado === 'pendiente' && puedeDecidir({ importe: fila.importe, propia: mia }, umbral, (p) => tiene(u, p)),
    puede_corregir: mando && ['pendiente', 'rechazada'].includes(fila.estado),
    puede_cancelar: mando && ['pendiente', 'aprobada'].includes(fila.estado) && !fila.pedida,
  };
}

const enEstado = (db: D1Database, id: number, estado: string) =>
  exigir(db, '(SELECT estado FROM solicitudes_compra WHERE id = ?) = ?', id, estado);
const paso = (db: D1Database, id: number, que: string, importe: number, comentario: string, usuario: number) =>
  db
    .prepare(
      'INSERT INTO solicitud_compra_pasos (solicitud_id, paso, importe, comentario, usuario_id) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(id, que, importe, comentario, usuario);

solicitudes.get('/solicitudes', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT ${COLUMNAS} FROM ${DESDE} WHERE x.organizacion_id = ?
     ORDER BY x.estado <> 'pendiente', x.estado <> 'aprobada', x.id DESC LIMIT 200`,
  )
    .bind(orgDe(c.get('user')))
    .all<Fila>();
  return reply<'getAlmacenSolicitudes'>(c, results.map(conSituacion));
});

solicitudes.get('/solicitudes/:id', async (c) => reply<'getAlmacenSolicitudesById'>(c, await buscarSolicitud(c)));

/** Lo que se escribe al pedir. Cada línea acaba con un precio aproximado, para saber quién la tiene que decidir. */
async function leer(c: Context<AppEnv>, u: SessionUser) {
  const db = c.env.DB;
  const b = await readOpBody<'postAlmacenSolicitudes'>(c);
  const motivo = text(b.motivo, 'para qué hace falta', 500);
  const ordenId = optionalId(b.orden_id, 'Orden');
  if (
    ordenId !== null &&
    !(await db
      .prepare(`SELECT 1 FROM ordenes o JOIN activos a ON a.id = o.activo_id WHERE o.id = ? AND ${filtroActivos(u)}`)
      .bind(ordenId)
      .first())
  )
    fail(400, 'Esa orden no existe');
  if (!Array.isArray(b.lineas) || !b.lineas.length) fail(400, 'Añade al menos una cosa que comprar');
  if (b.lineas.length > 50) fail(400, 'Una solicitud no puede tener más de 50 líneas');
  const { results } = await db
    .prepare(
      `SELECT r.id, r.descripcion, COALESCE((SELECT rp.precio FROM repuesto_proveedores rp WHERE rp.repuesto_id = r.id
         AND rp.precio > 0 ORDER BY rp.habitual DESC LIMIT 1), r.precio) AS precio
       FROM repuestos r WHERE r.activo = 1 AND r.id IN (SELECT value FROM json_each(?))`,
    )
    .bind(JSON.stringify(b.lineas.map((l) => Number(l?.repuesto_id) || 0)))
    .all<{ id: number; descripcion: string; precio: number }>();
  const catalogo = new Map(results.map((r) => [r.id, r]));
  const lineas = b.lineas.map((l) => {
    const repuesto_id = optionalId(l?.repuesto_id, 'Repuesto');
    const r = repuesto_id === null ? null : (catalogo.get(repuesto_id) ?? fail(400, 'Ese repuesto no existe'));
    const descripcion = r ? '' : text(l?.descripcion, 'qué hay que comprar', 200);
    const nombre = r?.descripcion ?? descripcion;
    return {
      repuesto_id,
      descripcion,
      cantidad: optionalNumber(l?.cantidad, 'Cantidad', 0.001, 1_000_000) ?? fail(400, `Falta cuánto: ${nombre}`),
      precio:
        optionalNumber(l?.precio, 'Precio', 0, 1_000_000) ||
        r?.precio ||
        fail(400, `Pon un precio aproximado: ${nombre}`),
    };
  });
  return {
    motivo,
    para_cuando: optionalDate(b.para_cuando, 'Para cuándo'),
    orden_id: ordenId,
    lineas,
    importe: importeDe(lineas),
  };
}

const guardarLineas = (db: D1Database, id: string, valores: number[], s: Awaited<ReturnType<typeof leer>>) =>
  s.lineas.map((l) =>
    db
      .prepare(
        `INSERT INTO solicitud_compra_lineas (repuesto_id, descripcion, cantidad, precio, solicitud_id)
         VALUES (?, ?, ?, ?, ${id})`,
      )
      .bind(l.repuesto_id, l.descripcion, l.cantidad, l.precio, ...valores),
  );

async function avisarParaDecidir(c: Context<AppEnv>, id: number, importe: number, motivo: string) {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  await db.batch(
    sentenciasNotificar(db, {
      para: permisoParaDecidir(importe, await umbralDe(db, org)),
      organizacion: org,
      salvo: c.get('user').id,
      tipo: 'compra',
      texto: `Solicitud de compra ${id} por decidir: ${motivo.slice(0, 120)}`,
      enlace: `/almacen/solicitudes/${id}`,
    }),
  );
}

solicitudes.post('/solicitudes', async (c) => {
  requirePermiso(c, 'almacen.consumir');
  const db = c.env.DB;
  const u = c.get('user');
  const s = await leer(c, u);
  const NUEVA = '(SELECT MAX(id) FROM solicitudes_compra)';
  const r = await db.batch<{ id: number }>([
    db
      .prepare(
        `INSERT INTO solicitudes_compra (organizacion_id, motivo, para_cuando, orden_id, creado_por)
         VALUES (?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(orgDe(u), s.motivo, s.para_cuando, s.orden_id, u.id),
    ...guardarLineas(db, NUEVA, [], s),
    db
      .prepare(
        `INSERT INTO solicitud_compra_pasos (solicitud_id, paso, importe, usuario_id) VALUES (${NUEVA}, 'enviada', ?, ?)`,
      )
      .bind(s.importe, u.id),
  ]);
  const id = r[0]!.results[0]!.id;
  await avisarParaDecidir(c, id, s.importe, s.motivo);
  return reply<'postAlmacenSolicitudes'>(c, { id }, 201);
});

/** Corregirla mientras no se ha decidido, o después de que la rechacen: vuelve a quedar por decidir. */
solicitudes.put('/solicitudes/:id', async (c) => {
  requirePermiso(c, 'almacen.consumir');
  const db = c.env.DB;
  const u = c.get('user');
  const actual = await buscarSolicitud(c);
  if (!actual.puede_corregir)
    fail(409, 'Solo la corrige quien la pidió o quien lleva el almacén, mientras no esté aprobada');
  const s = await leer(c, u);
  await db.batch([
    enEstado(db, actual.id, actual.estado),
    db
      .prepare(
        "UPDATE solicitudes_compra SET estado = 'pendiente', motivo = ?, para_cuando = ?, orden_id = ? WHERE id = ?",
      )
      .bind(s.motivo, s.para_cuando, s.orden_id, actual.id),
    db.prepare('DELETE FROM solicitud_compra_lineas WHERE solicitud_id = ?').bind(actual.id),
    ...guardarLineas(db, '?', [actual.id], s),
    paso(db, actual.id, 'corregida', s.importe, '', u.id),
  ]);
  await avisarParaDecidir(c, actual.id, s.importe, s.motivo);
  return reply<'putAlmacenSolicitudesById'>(c, { ok: true });
});

/** Aprobar todo, aprobar una parte o rechazar. Si se quita algo, hay que explicarlo. */
solicitudes.post('/solicitudes/:id/decision', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const s = await buscarSolicitud(c);
  if (s.estado !== 'pendiente') fail(409, 'Esa solicitud ya está decidida');
  if (!s.puede_decidir)
    fail(
      403,
      s.creado_por_id === u.id
        ? 'Lo que pides tú lo decide otra persona'
        : 'Por su importe, la decide quien aprueba las compras',
    );
  const b = await readOpBody<'postAlmacenSolicitudesByIdDecision'>(c);
  const decision = oneOf(b.decision, ['aprobar', 'rechazar'] as const, 'Decisión');
  const comentario = optionalText(b.comentario, 500);
  const pedidas = new Map((b.lineas ?? []).map((l) => [Number(l.linea_id), l.cantidad]));
  for (const id of pedidas.keys())
    if (!s.lineas.some((l) => l.id === id)) fail(409, 'La solicitud ha cambiado: vuelve a abrirla');
  const lineas = s.lineas.map((l) => ({
    id: l.id,
    precio: l.precio,
    pedida: l.cantidad,
    cantidad: decision === 'rechazar' ? 0 : (optionalNumber(pedidas.get(l.id), 'Cantidad', 0, 1_000_000) ?? l.cantidad),
  }));
  if (lineas.some((l) => l.cantidad > l.pedida)) fail(400, 'No se puede aprobar más de lo que se pide');
  const total = lineas.reduce((n, l) => n + l.cantidad, 0);
  if (decision === 'aprobar' && !total) fail(400, 'Si no se compra nada, recházala');
  const recorta = lineas.some((l) => l.cantidad < l.pedida);
  if (recorta && !comentario) fail(400, 'Explica por qué no se aprueba todo');
  const importe = importeDe(lineas);
  await db.batch([
    enEstado(db, s.id, 'pendiente'),
    // Si la han corregido mientras se decidía, sus líneas ya no son estas.
    exigir(
      db,
      '(SELECT COALESCE(MAX(id), 0) FROM solicitud_compra_lineas WHERE solicitud_id = ?) = ?',
      s.id,
      Math.max(...lineas.map((l) => l.id)),
    ),
    ...lineas.map((l) =>
      db.prepare('UPDATE solicitud_compra_lineas SET aprobada = ? WHERE id = ?').bind(l.cantidad, l.id),
    ),
    db
      .prepare('UPDATE solicitudes_compra SET estado = ? WHERE id = ?')
      .bind(decision === 'aprobar' ? 'aprobada' : 'rechazada', s.id),
    paso(db, s.id, decision === 'aprobar' ? 'aprobada' : 'rechazada', importe, comentario, u.id),
    ...(s.creado_por_id === null
      ? []
      : sentenciasNotificar(db, {
          para: [s.creado_por_id],
          salvo: u.id,
          tipo: 'compra',
          texto:
            decision === 'rechazar'
              ? `No se compra lo que pediste (solicitud ${s.id}): ${comentario.slice(0, 150)}`
              : `Aprobada ${recorta ? 'en parte ' : ''}tu solicitud de compra ${s.id}`,
          enlace: `/almacen/solicitudes/${s.id}`,
        })),
  ]);
  return reply<'postAlmacenSolicitudesByIdDecision'>(c, { ok: true });
});

solicitudes.post('/solicitudes/:id/cancelar', async (c) => {
  requirePermiso(c, 'almacen.consumir');
  const db = c.env.DB;
  const s = await buscarSolicitud(c);
  if (!s.puede_cancelar) fail(409, 'Ya no se puede cancelar: hay material pedido, está cerrada o no es tuya');
  await db.batch([
    enEstado(db, s.id, s.estado),
    exigir(db, `NOT EXISTS (SELECT 1 FROM solicitud_compra_lineas l WHERE l.solicitud_id = ? AND ${PEDIDA} > 0)`, s.id),
    db.prepare("UPDATE solicitudes_compra SET estado = 'cancelada' WHERE id = ?").bind(s.id),
    paso(db, s.id, 'cancelada', s.importe, '', c.get('user').id),
  ]);
  return reply<'postAlmacenSolicitudesByIdCancelar'>(c, { ok: true });
});

export interface LineaPedida {
  id: number;
  cantidad: number;
  /** El aproximado de la solicitud, por si no hay otro mejor. */
  precio: number;
  /** El de la oferta elegida: manda sobre todos. */
  ofrecido?: number;
  sinArticulo: boolean;
  repuesto_id: number;
  proveedor_id: number;
}

/**
 * Mete lo aprobado en el pedido en borrador de cada proveedor, que se abre si no lo hay. Lo de `despues` entra en la misma
 * operación, y recibe cómo encontrar ese borrador (proveedor y organización).
 */
export async function pasarAPedidos(
  c: Context<AppEnv>,
  solicitud: number,
  lineas: LineaPedida[],
  despues?: (borrador: string, org: number) => D1PreparedStatement[],
) {
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const proveedores = [...new Set(lineas.map((l) => l.proveedor_id))];
  const lista = JSON.stringify(proveedores);
  const repuestos = [...new Set(lineas.map((l) => l.repuesto_id))];
  const [hay, articulos] = await Promise.all([
    db
      .prepare('SELECT COUNT(*) AS n FROM proveedores WHERE activo = 1 AND id IN (SELECT value FROM json_each(?))')
      .bind(lista)
      .first<{ n: number }>(),
    db
      .prepare('SELECT COUNT(*) AS n FROM repuestos WHERE activo = 1 AND id IN (SELECT value FROM json_each(?))')
      .bind(JSON.stringify(repuestos))
      .first<{ n: number }>(),
  ]);
  if (hay!.n < proveedores.length) fail(400, 'Ese proveedor no existe o no está en uso');
  if (articulos!.n < repuestos.length) fail(400, 'Ese repuesto no existe o está dado de baja');
  const BORRADOR = `(SELECT MAX(id) FROM pedidos WHERE proveedor_id = ? AND organizacion_id = ? AND estado = 'borrador')`;
  await db.batch([
    enEstado(db, solicitud, 'aprobada'),
    db
      .prepare(
        `INSERT INTO pedidos (proveedor_id, notas, creado_por, organizacion_id)
         SELECT j.value, ?1, ?3, ?2 FROM json_each(?4) j WHERE NOT EXISTS (SELECT 1 FROM pedidos p
           WHERE p.proveedor_id = j.value AND p.organizacion_id = ?2 AND p.estado = 'borrador')`,
      )
      .bind(`De la solicitud ${solicitud}`, org, u.id, lista),
    ...lineas.flatMap((l) => [
      ...(l.sinArticulo
        ? [
            db
              .prepare('UPDATE solicitud_compra_lineas SET repuesto_id = ? WHERE id = ? AND repuesto_id IS NULL')
              .bind(l.repuesto_id, l.id),
          ]
        : []),
      db
        .prepare(
          `INSERT INTO pedido_lineas (pedido_id, repuesto_id, cantidad, precio, solicitud_linea_id)
           VALUES (${BORRADOR}, ?, ?, COALESCE(?, (SELECT precio FROM repuesto_proveedores WHERE repuesto_id = ?
             AND proveedor_id = ? ORDER BY habitual DESC LIMIT 1), ?), ?)`,
        )
        .bind(
          l.proveedor_id,
          org,
          l.repuesto_id,
          l.cantidad,
          l.ofrecido ?? null,
          l.repuesto_id,
          l.proveedor_id,
          l.precio,
          l.id,
        ),
      exigir(db, `(SELECT l.aprobada - ${PEDIDA} FROM solicitud_compra_lineas l WHERE l.id = ?) > -0.0001`, l.id),
    ]),
    ...(despues?.(BORRADOR, org) ?? []),
  ]);
  const { results } = await db
    .prepare(
      `SELECT MAX(x.id) AS id, p.nombre AS proveedor FROM pedidos x JOIN proveedores p ON p.id = x.proveedor_id
       WHERE x.organizacion_id = ? AND x.estado = 'borrador' AND x.proveedor_id IN (SELECT value FROM json_each(?))
       GROUP BY x.proveedor_id ORDER BY 1`,
    )
    .bind(org, lista)
    .all<{ id: number; proveedor: string }>();
  return results;
}

/**
 * Pasa lo aprobado a pedidos en borrador, uno por proveedor (si ya hay un borrador suyo, se añade a él). Cada línea del
 * pedido queda unida a la de la solicitud, y nunca se pide más de lo aprobado.
 */
solicitudes.post('/solicitudes/:id/pedir', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const s = await buscarSolicitud(c);
  if (s.estado !== 'aprobada') fail(409, 'Solo se pide lo que está aprobado');
  const b = await readOpBody<'postAlmacenSolicitudesByIdPedir'>(c);
  if (!Array.isArray(b.lineas) || !b.lineas.length) fail(400, 'No has marcado nada que pedir');
  const lineas = b.lineas.map((x) => {
    const l = s.lineas.find((y) => y.id === Number(x?.linea_id)) ?? fail(400, 'Esa línea no es de esta solicitud');
    const cantidad =
      optionalNumber(x.cantidad, 'Cantidad', 0.001, 1_000_000) ?? fail(400, `Falta cuánto: ${l.descripcion}`);
    if (cantidad > l.por_pedir) fail(409, `De ${l.descripcion} solo quedan ${l.por_pedir} por pedir`);
    return {
      id: l.id,
      cantidad,
      precio: l.precio,
      sinArticulo: l.repuesto_id === null,
      repuesto_id:
        l.repuesto_id ??
        optionalId(x.repuesto_id, 'Artículo') ??
        fail(400, `Elige qué artículo del almacén es: ${l.descripcion}`),
      proveedor_id: optionalId(x.proveedor_id, 'Proveedor') ?? fail(400, `Elige a quién se compra: ${l.descripcion}`),
    };
  });
  if (new Set(lineas.map((l) => l.id)).size < lineas.length) fail(400, 'Hay una línea repetida');
  return reply<'postAlmacenSolicitudesByIdPedir'>(c, { pedidos: await pasarAPedidos(c, s.id, lineas) }, 201);
});
