import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, optionalDate, optionalId, optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { caducada, costeElegido, pideMotivo, totalDe } from '../domain/ofertas.ts';
import { puedeDecidir } from '../domain/solicitudes.ts';
import { buscarSolicitud, pasarAPedidos, umbralDe } from './solicitudes.ts';

/**
 * Pedir precio de lo aprobado a varios proveedores, apuntar lo que contestan, compararlo y elegir. De lo elegido salen
 * los pedidos. Se monta en /api/almacen.
 */
export const ofertasMaterial = new Hono<AppEnv>();

type Oferta = OpResponse<'getAlmacenSolicitudesByIdOfertas'>['ofertas'][number];
type Linea = Oferta['lineas'][number];
type Fila = Omit<Oferta, 'homologado' | 'caducada' | 'total' | 'faltan' | 'distintas' | 'lineas'> & {
  homologado: number;
  lineas: string;
};
type Solicitud = Awaited<ReturnType<typeof buscarSolicitud>>;
const hoy = () => nowStamp().slice(0, 10);

async function ofertasDe(c: Context<AppEnv>, s: Solicitud): Promise<Oferta[]> {
  const { results } = await c.env.DB.prepare(
    `SELECT x.id, x.proveedor_id, p.nombre AS proveedor,
       (p.homologado = 1 AND (p.homologado_hasta IS NULL OR p.homologado_hasta >= ?1)) AS homologado,
       (SELECT v.nota FROM valoraciones v WHERE v.proveedor_id = p.id AND v.organizacion_id = ?2
          AND v.para = 'material' AND v.estado = 'aprobada' ORDER BY v.id DESC LIMIT 1) AS valoracion,
       x.version, x.estado, x.limite, x.recibida, x.portes, x.plazo_dias, x.garantia_meses, x.valida_hasta,
       x.referencia, x.condiciones,
       (SELECT json_group_array(json_object('id', l.id, 'linea_id', l.solicitud_linea_id, 'cantidad', l.cantidad,
          'precio', l.precio, 'diferencia', l.diferencia, 'elegida', COALESCE((SELECT SUM(e.cantidad)
            FROM oferta_material_elecciones e LEFT JOIN pedidos pd ON pd.id = e.pedido_id
            WHERE e.oferta_linea_id = l.id AND pd.estado <> 'cancelado'), 0)))
        FROM oferta_material_lineas l WHERE l.oferta_id = x.id) AS lineas
     FROM ofertas_material x JOIN proveedores p ON p.id = x.proveedor_id
     WHERE x.solicitud_id = ?3 ORDER BY x.estado IN ('sustituida', 'no_recibida'), x.estado = 'pedida', x.id`,
  )
    .bind(hoy(), orgDe(c.get('user')), s.id)
    .all<Fila>();
  // Se compara sobre todo lo aprobado, esté pedido o no: así la comparación no cambia al ir comprando.
  const falta = s.lineas.filter((l) => l.aprobada).map((l) => ({ id: l.id, cantidad: l.aprobada! }));
  return results.map((f) => {
    const lineas = JSON.parse(f.lineas) as Linea[];
    const { total, faltan, distintas } = totalDe(comparable({ ...f, lineas }), falta);
    return {
      ...f,
      homologado: !!f.homologado,
      caducada: f.estado === 'recibida' && caducada(f, hoy()),
      lineas,
      total: f.recibida ? total : null,
      faltan: f.recibida ? faltan : 0,
      distintas,
    };
  });
}
const comparable = (o: Pick<Oferta, 'id' | 'portes' | 'valida_hasta' | 'lineas'>) => ({
  ...{ id: o.id, portes: o.portes, valida_hasta: o.valida_hasta },
  lineas: o.lineas.map(({ linea_id, ...l }) => ({ ...l, solicitud_linea_id: linea_id })),
});

/** Los precios de unos no son cosa de todos: los ve quien compra o quien aprueba las compras. */
ofertasMaterial.get('/solicitudes/:id/ofertas', async (c) => {
  const u = c.get('user');
  if (!tiene(u, 'almacen.gestionar') && !tiene(u, 'compras.aprobar')) fail(403, 'No tienes permiso para esto');
  const s = await buscarSolicitud(c);
  const [ofertas, elecciones] = await Promise.all([
    ofertasDe(c, s),
    c.env.DB.prepare(
      `SELECT p.nombre AS proveedor, COALESCE(r.descripcion, sl.descripcion) AS descripcion,
         COALESCE(r.unidad, 'ud') AS unidad, e.cantidad, e.motivo, e.pedido_id, u.nombre AS usuario, e.creado
       FROM ofertas_material x JOIN oferta_material_lineas l ON l.oferta_id = x.id
       JOIN oferta_material_elecciones e ON e.oferta_linea_id = l.id JOIN proveedores p ON p.id = x.proveedor_id
       JOIN solicitud_compra_lineas sl ON sl.id = l.solicitud_linea_id LEFT JOIN repuestos r ON r.id = sl.repuesto_id
       LEFT JOIN usuarios u ON u.id = e.usuario_id WHERE x.solicitud_id = ? ORDER BY e.id`,
    )
      .bind(s.id)
      .all<OpResponse<'getAlmacenSolicitudesByIdOfertas'>['elecciones'][number]>(),
  ]);
  return reply<'getAlmacenSolicitudesByIdOfertas'>(c, {
    ofertas,
    elecciones: elecciones.results,
    puede: s.estado === 'aprobada' && tiene(u, 'almacen.gestionar'),
  });
});

async function comprando(c: Context<AppEnv>): Promise<Solicitud> {
  requirePermiso(c, 'almacen.gestionar');
  const s = await buscarSolicitud(c);
  if (s.estado !== 'aprobada') fail(409, 'Solo se piden ofertas de lo que está aprobado');
  return s;
}
const apuntar = (c: Context<AppEnv>, s: Solicitud, accion: string, detalle: string) =>
  auditar(c, {
    accion,
    modulo: 'almacen',
    objeto: `solicitud:${s.id}`,
    detalle,
    organizacion_id: orgDe(c.get('user')),
  });

/** A quien ya se le ha pedido no se le pide otra vez. */
ofertasMaterial.post('/solicitudes/:id/ofertas', async (c) => {
  const s = await comprando(c);
  const db = c.env.DB;
  const b = await readOpBody<'postAlmacenSolicitudesByIdOfertas'>(c);
  const ids = [...new Set((b.proveedores ?? []).map(Number))];
  if (!ids.length) fail(400, 'Marca al menos un proveedor');
  if (ids.length > 10) fail(400, 'No se puede pedir precio a más de 10 a la vez');
  const limite = optionalDate(b.limite, 'Hasta cuándo');
  const lista = JSON.stringify(ids);
  const [hay, vivas] = await Promise.all([
    db
      .prepare('SELECT COUNT(*) AS n FROM proveedores WHERE activo = 1 AND id IN (SELECT value FROM json_each(?))')
      .bind(lista)
      .first<number>('n'),
    db
      .prepare(
        `SELECT p.nombre FROM ofertas_material x JOIN proveedores p ON p.id = x.proveedor_id
         WHERE x.solicitud_id = ? AND x.estado IN ('pedida', 'recibida')
           AND x.proveedor_id IN (SELECT value FROM json_each(?))`,
      )
      .bind(s.id, lista)
      .all<{ nombre: string }>(),
  ]);
  if (hay !== ids.length) fail(400, 'Ese proveedor no existe o no está en uso');
  if (vivas.results.length) fail(409, `Ya se le ha pedido a ${vivas.results.map((x) => x.nombre).join(', ')}`);
  await db.batch([
    exigir(
      db,
      `NOT EXISTS (SELECT 1 FROM ofertas_material WHERE solicitud_id = ? AND estado IN ('pedida', 'recibida')
         AND proveedor_id IN (SELECT value FROM json_each(?)))`,
      s.id,
      lista,
    ),
    db
      .prepare(
        `INSERT INTO ofertas_material (solicitud_id, proveedor_id, limite, creado_por)
         SELECT ?, value, ?, ? FROM json_each(?)`,
      )
      .bind(s.id, limite, c.get('user').id, lista),
    apuntar(
      c,
      s,
      'ofertas_material.pedir',
      `Precio pedido a ${ids.length} ${ids.length === 1 ? 'proveedor' : 'proveedores'}`,
    ),
  ]);
  return reply<'postAlmacenSolicitudesByIdOfertas'>(c, { ok: true }, 201);
});

/** Apuntar lo que contesta. Si ya había contestado, lo de antes se guarda como sustituido. */
ofertasMaterial.put('/solicitudes/:id/ofertas/:oferta', async (c) => {
  const s = await comprando(c);
  const db = c.env.DB;
  const id = param(c, 'oferta');
  const x =
    (await db
      .prepare(
        'SELECT id, proveedor_id, estado, version, limite FROM ofertas_material WHERE id = ? AND solicitud_id = ?',
      )
      .bind(id, s.id)
      .first<Pick<Oferta, 'id' | 'proveedor_id' | 'estado' | 'version' | 'limite'>>()) ??
    fail(404, 'Esa oferta no existe');
  if (x.estado === 'sustituida') fail(409, 'Esa oferta ya no se cambia');
  const b = await readOpBody<'putAlmacenSolicitudesByIdOfertasByOferta'>(c);
  const igual = exigir(db, '(SELECT estado FROM ofertas_material WHERE id = ?) = ?', x.id, x.estado);
  if (b.no_llega) {
    if (x.estado !== 'pedida') fail(409, 'Esa oferta sí llegó');
    await db.batch([igual, db.prepare(`UPDATE ofertas_material SET estado = 'no_recibida' WHERE id = ?`).bind(x.id)]);
    return reply<'putAlmacenSolicitudesByIdOfertasByOferta'>(c, { ok: true });
  }
  const pedibles = s.lineas.filter((l) => l.aprobada);
  const lineas = (b.lineas ?? []).map((l) => {
    const de = pedibles.find((y) => y.id === Number(l?.linea_id)) ?? fail(400, 'Esa línea no es de esta solicitud');
    return {
      linea: de.id,
      cantidad:
        optionalNumber(l.cantidad, 'Cantidad', 0.001, 1_000_000) ?? fail(400, `Falta cuánto: ${de.descripcion}`),
      precio: optionalNumber(l.precio, 'Precio', 0, 1_000_000) ?? fail(400, `Falta el precio: ${de.descripcion}`),
      diferencia: optionalText(l.diferencia, 300),
    };
  });
  if (!lineas.length) fail(400, 'Pon el precio de al menos una cosa');
  if (new Set(lineas.map((l) => l.linea)).size < lineas.length) fail(400, 'Hay una línea repetida');
  const entero = (v: unknown, que: string, max: number) => {
    const n = optionalNumber(v, que, 0, max);
    return n === null ? null : Math.round(n);
  };
  const datos = [
    nowStamp(),
    optionalNumber(b.portes, 'Portes', 0, 1_000_000) ?? 0,
    entero(b.plazo_dias, 'Plazo', 1000),
    entero(b.garantia_meses, 'Garantía', 240),
    optionalDate(b.valida_hasta, 'Vale hasta'),
    optionalText(b.referencia, 80),
    optionalText(b.condiciones, 1000),
  ];
  const nueva = x.estado === 'recibida';
  const CUAL = nueva ? '(SELECT MAX(id) FROM ofertas_material)' : String(x.id);
  await db.batch([
    igual,
    ...(nueva
      ? [
          db.prepare(`UPDATE ofertas_material SET estado = 'sustituida' WHERE id = ?`).bind(x.id),
          db
            .prepare(
              `INSERT INTO ofertas_material (recibida, portes, plazo_dias, garantia_meses, valida_hasta, referencia,
                 condiciones, solicitud_id, proveedor_id, limite, version, creado_por, estado)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'recibida')`,
            )
            .bind(...datos, s.id, x.proveedor_id, x.limite, x.version + 1, c.get('user').id),
        ]
      : [
          db
            .prepare(
              `UPDATE ofertas_material SET estado = 'recibida', recibida = ?, portes = ?, plazo_dias = ?,
                 garantia_meses = ?, valida_hasta = ?, referencia = ?, condiciones = ? WHERE id = ?`,
            )
            .bind(...datos, x.id),
        ]),
    db
      .prepare(
        `INSERT INTO oferta_material_lineas (oferta_id, solicitud_linea_id, cantidad, precio, diferencia)
         SELECT ${CUAL}, json_extract(value, '$.linea'), json_extract(value, '$.cantidad'),
           json_extract(value, '$.precio'), json_extract(value, '$.diferencia') FROM json_each(?)`,
      )
      .bind(JSON.stringify(lineas)),
  ]);
  return reply<'putAlmacenSolicitudesByIdOfertasByOferta'>(c, { ok: true });
});

/**
 * Elegir: de cada cosa, a quién se le compra y cuánto, que puede ser repartido entre varios. Pasa al pedido en borrador
 * de cada uno con el precio que ofreció. Si sale más caro de lo que se aprobó, lo elige quien podría aprobarlo.
 */
ofertasMaterial.post('/solicitudes/:id/ofertas/elegir', async (c) => {
  const s = await comprando(c);
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postAlmacenSolicitudesByIdOfertasElegir'>(c);
  if (!Array.isArray(b.lineas) || !b.lineas.length) fail(400, 'No has elegido nada');
  const recibidas = (await ofertasDe(c, s)).filter((o) => o.estado === 'recibida');
  const ofrecidas = recibidas.flatMap((o) => o.lineas.map((l) => ({ ...l, oferta: o })));
  const elegidas = b.lineas.map((e) => {
    const l =
      ofrecidas.find((y) => y.id === Number(e?.oferta_linea_id)) ??
      fail(409, 'Esa oferta ya no está: vuelve a abrirla');
    const de = s.lineas.find((y) => y.id === l.linea_id)!;
    if (l.oferta.caducada) fail(409, `La oferta de ${l.oferta.proveedor} ha caducado: pide que la renueve`);
    const cantidad =
      optionalNumber(e.cantidad, 'Cantidad', 0.001, 1_000_000) ?? fail(400, `Falta cuánto: ${de.descripcion}`);
    if (cantidad > l.cantidad) fail(409, `${l.oferta.proveedor} solo ofrece ${l.cantidad} de ${de.descripcion}`);
    return {
      oferta_linea: l.id,
      oferta_id: l.oferta.id,
      portes: l.oferta.portes,
      cantidad,
      precio: l.precio,
      de,
      sinArticulo: de.repuesto_id === null,
      repuesto_id:
        de.repuesto_id ??
        optionalId(e.repuesto_id, 'Artículo') ??
        fail(400, `Elige qué artículo del almacén es: ${de.descripcion}`),
      proveedor_id: l.oferta.proveedor_id,
    };
  });
  if (new Set(elegidas.map((l) => l.oferta_linea)).size < elegidas.length) fail(400, 'Hay una línea repetida');
  for (const de of new Set(elegidas.map((l) => l.de))) {
    const suma = elegidas.reduce((n, l) => n + (l.de === de ? l.cantidad : 0), 0);
    if (suma > de.por_pedir + 0.0001) fail(409, `De ${de.descripcion} solo quedan ${de.por_pedir} por pedir`);
  }
  const cuesta = costeElegido(elegidas);
  const aprobado = elegidas.reduce((n, l) => n + l.cantidad * l.de.precio, 0);
  if (
    cuesta > aprobado + 0.005 &&
    !puedeDecidir({ importe: cuesta, propia: s.creado_por_id === u.id }, await umbralDe(db, orgDe(u)), (p) =>
      tiene(u, p),
    )
  )
    fail(403, 'Cuesta más de lo que se aprobó: lo tiene que elegir quien aprueba las compras');
  const motivo = pideMotivo(
    elegidas.map((l) => l.oferta_linea),
    recibidas.map(comparable),
    hoy(),
  )
    ? text(b.motivo, 'por qué se elige', 300)
    : optionalText(b.motivo, 300) || 'Es lo más barato';
  const pedidos = await pasarAPedidos(
    c,
    s.id,
    elegidas.map((l) => ({ ...l, id: l.de.id, precio: l.de.precio, ofrecido: l.precio })),
    (borrador, org) => [
      ...elegidas.map((l) =>
        db
          .prepare(
            `INSERT INTO oferta_material_elecciones (oferta_linea_id, cantidad, motivo, usuario_id, pedido_id)
             SELECT ?, ?, ?, ?, ${borrador}`,
          )
          .bind(l.oferta_linea, l.cantidad, motivo, u.id, l.proveedor_id, org),
      ),
      // El pedido no tiene portes aparte: se apuntan en sus notas, una vez, para que no se olviden.
      ...recibidas
        .filter((o) => o.portes > 0 && elegidas.some((l) => l.oferta_id === o.id) && !o.lineas.some((l) => l.elegida))
        .map((o) =>
          db
            .prepare(`UPDATE pedidos SET notas = trim(notas || ?) WHERE id = ${borrador}`)
            .bind(`. Portes según su oferta: ${o.portes.toFixed(2).replace('.', ',')} € sin IVA.`, o.proveedor_id, org),
        ),
      exigir(
        db,
        `NOT EXISTS (SELECT 1 FROM ofertas_material WHERE estado <> 'recibida'
           AND id IN (SELECT value FROM json_each(?)))`,
        JSON.stringify(elegidas.map((l) => l.oferta_id)),
      ),
      apuntar(
        c,
        s,
        'ofertas_material.elegir',
        `De la solicitud ${s.id}, ${elegidas.length === 1 ? 'una cosa' : `${elegidas.length} cosas`}`,
      ),
    ],
  );
  return reply<'postAlmacenSolicitudesByIdOfertasElegir'>(c, { pedidos }, 201);
});
