import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { enPrueba, filtroActivos, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { oneOf, optionalDate, optionalId, optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { leerLotes } from '../domain/lotes.ts';
import { ACCIONES_REPARACION, type EstadoReparacion, precioReparada, sePuede } from '../domain/reparaciones.ts';
import { comprobarLotes, loteQueSale } from './lotes.ts';
import { estadoRepuesto, sentenciasEntrada, sentenciasMovimiento } from './stock.ts';

/**
 * Piezas que se arreglan en vez de tirarse. Mientras no se comprueba que sirven, no cuentan en las existencias. Se monta
 * en /api/almacen.
 */
export const reparaciones = new Hono<AppEnv>();

type Reparacion = OpResponse<'getAlmacenReparaciones'>[number];
const ULTIMA = '(SELECT MAX(id) FROM reparaciones_material)';

/** Lo que está en marcha y, detrás, lo último terminado. */
reparaciones.get('/reparaciones', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT x.id, x.repuesto_id, r.codigo, r.descripcion, r.unidad, r.control, 
       -- El precio medio baja al entrar piezas arregladas: manda el del proveedor.
       COALESCE((SELECT rp.precio FROM repuesto_proveedores rp WHERE rp.repuesto_id = r.id AND rp.precio > 0
         ORDER BY rp.habitual DESC LIMIT 1), r.precio) AS precio_nueva, x.cantidad,
       x.orden_id, o.titulo AS orden, x.que_le_pasa, x.estado, x.proveedor_id, p.nombre AS proveedor, x.prevista,
       x.coste, x.aptas, al.nombre AS almacen, x.creado,
       (SELECT json_group_array(json_object('paso', z.paso, 'texto', z.texto, 'usuario', z.nombre, 'creado', z.creado))
        FROM (SELECT y.paso, y.texto, u.nombre, y.creado FROM reparacion_material_pasos y
          LEFT JOIN usuarios u ON u.id = y.usuario_id WHERE y.reparacion_id = x.id ORDER BY y.id) z) AS pasos
     FROM reparaciones_material x JOIN repuestos r ON r.id = x.repuesto_id LEFT JOIN ordenes o ON o.id = x.orden_id
     LEFT JOIN proveedores p ON p.id = x.proveedor_id LEFT JOIN almacenes al ON al.id = x.almacen_id
     WHERE x.organizacion_id = ?
     ORDER BY x.estado IN ('apta', 'baja'), CASE WHEN x.estado IN ('apta', 'baja') THEN -x.id ELSE x.id END LIMIT 200`,
  )
    .bind(orgDe(c.get('user')))
    .all<Omit<Reparacion, 'pasos'> & { pasos: string }>();
  return reply<'getAlmacenReparaciones'>(
    c,
    results.map((x) => ({ ...x, pasos: JSON.parse(x.pasos) as Reparacion['pasos'] })),
  );
});

const paso = (db: D1Database, id: number | null, que: string, texto: string, usuario: number) =>
  db
    .prepare(
      `INSERT INTO reparacion_material_pasos (reparacion_id, paso, texto, usuario_id)
       VALUES (COALESCE(?, ${ULTIMA}), ?, ?, ?)`,
    )
    .bind(id, que, texto, usuario);

/** La que se quita de una máquina la apunta quien hace el trabajo. Sacarla del almacén es de quien lo lleva. */
reparaciones.post('/reparaciones', async (c) => {
  requirePermiso(c, 'almacen.consumir');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postAlmacenReparaciones'>(c);
  const repuesto = optionalId(b.repuesto_id, 'Repuesto') ?? fail(400, 'Elige qué pieza es');
  const cantidad = optionalNumber(b.cantidad, 'Cantidad', 0.001, 1_000_000) ?? fail(400, 'Falta cuántas son');
  const que = text(b.que_le_pasa, 'qué le pasa', 500);
  const orden = optionalId(b.orden_id, 'Orden');
  const almacen = optionalId(b.almacen_id, 'Almacén');
  if (almacen !== null) requirePermiso(c, 'almacen.gestionar');
  if (almacen !== null && orden !== null)
    fail(400, 'O se quitó en una orden o sale del almacén, pero no las dos cosas');
  if (!(await db.prepare('SELECT 1 FROM repuestos WHERE id = ? AND activo = 1').bind(repuesto).first()))
    fail(400, 'Ese repuesto no existe o está dado de baja');
  if (
    orden !== null &&
    !(await db
      .prepare(`SELECT 1 FROM ordenes o JOIN activos a ON a.id = o.activo_id WHERE o.id = ? AND ${filtroActivos(u)}`)
      .bind(orden)
      .first())
  )
    fail(400, 'Esa orden no existe');
  let sale: D1PreparedStatement[] = [];
  let valor = 0;
  if (almacen !== null) {
    const r = await estadoRepuesto(db, repuesto, almacen, org);
    if (cantidad > r.enAlmacen) fail(409, `En ese almacén solo hay ${r.enAlmacen}`);
    const lote_id = await loteQueSale(db, org, r, almacen, b.lote_id, cantidad, false);
    valor = r.precio;
    sale = [
      ...sentenciasMovimiento(db, {
        ...{ repuesto_id: r.id, almacen_id: almacen, tipo: 'ajuste', cantidad: -cantidad, precio: r.precio, lote_id },
        ...{ usuario_id: u.id, comentario: 'Sale a arreglar' },
      }),
      exigir(
        db,
        '(SELECT cantidad FROM existencias WHERE repuesto_id = ? AND almacen_id = ?) > -0.0001',
        r.id,
        almacen,
      ),
    ];
  }
  const r = await db.batch<{ id: number }>([
    db
      .prepare(
        `INSERT INTO reparaciones_material (organizacion_id, repuesto_id, cantidad, orden_id, que_le_pasa, valor,
           creado_por) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(org, repuesto, cantidad, orden, que, valor, u.id),
    paso(db, null, 'apuntada', que, u.id),
    ...sale,
  ]);
  return reply<'postAlmacenReparaciones'>(c, { id: r[0]!.results[0]!.id }, 201);
});

reparaciones.post('/reparaciones/:id/paso', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const x =
    (await db
      .prepare(
        `SELECT id, repuesto_id, cantidad, orden_id, que_le_pasa, estado, valor, coste FROM reparaciones_material
         WHERE id = ? AND organizacion_id = ?`,
      )
      .bind(param(c), org)
      .first<{
        id: number;
        repuesto_id: number;
        cantidad: number;
        orden_id: number | null;
        que_le_pasa: string;
        estado: EstadoReparacion;
        valor: number;
        coste: number;
      }>()) ?? fail(404, 'Esa pieza no existe');
  const b = await readOpBody<'postAlmacenReparacionesByIdPaso'>(c);
  const accion = oneOf(b.accion, ACCIONES_REPARACION, 'Qué se hace');
  if (!sePuede(accion, x.estado))
    fail(409, accion === 'comprobar' ? 'Primero hay que arreglarla' : 'Eso ya no se puede hacer con esta pieza');
  const igual = exigir(db, '(SELECT estado FROM reparaciones_material WHERE id = ?) = ?', x.id, x.estado);
  const cambiar = (campos: Record<string, string | number | null>) =>
    db
      .prepare(
        `UPDATE reparaciones_material SET ${Object.keys(campos)
          .map((k) => `${k} = ?`)
          .join(', ')} WHERE id = ?`,
      )
      .bind(...Object.values(campos), x.id);

  if (accion === 'enviar') {
    const proveedor_id = optionalId(b.proveedor_id, 'Proveedor');
    const suyo =
      proveedor_id === null
        ? null
        : ((await db
            .prepare('SELECT nombre FROM proveedores WHERE id = ? AND activo = 1')
            .bind(proveedor_id)
            .first<string>('nombre')) ?? fail(400, 'Ese proveedor no existe o no está en uso'));
    const nota = optionalText(b.texto, 300);
    await db.batch([
      igual,
      cambiar({ estado: 'reparando', proveedor_id, prevista: optionalDate(b.prevista, 'Cuándo vuelve') }),
      paso(db, x.id, 'enviada', `${suyo ?? 'La arregla el personal propio'}${nota ? `. ${nota}` : ''}`, u.id),
    ]);
  } else if (accion === 'arreglada') {
    await db.batch([
      igual,
      // Si vuelve a arreglarse, se suma a lo que ya costó.
      cambiar({
        estado: 'por_comprobar',
        coste: x.coste + (optionalNumber(b.coste, 'Coste', 0, 1_000_000) ?? 0),
      }),
      paso(db, x.id, 'arreglada', text(b.texto, 'qué se le ha hecho', 500), u.id),
    ]);
  } else if (accion === 'tirar') {
    await db.batch([
      igual,
      cambiar({ estado: 'baja', aptas: 0 }),
      paso(db, x.id, 'baja', text(b.texto, 'por qué no tiene arreglo', 500), u.id),
    ]);
  } else {
    const aptas = optionalNumber(b.aptas, 'Cuántas sirven', 0, 1_000_000) ?? fail(400, 'Falta cuántas sirven');
    if (aptas > x.cantidad) fail(400, `Solo hay ${x.cantidad}`);
    const resultado = text(b.texto, 'cómo se ha comprobado', 500);
    const mal = Math.round((x.cantidad - aptas) * 10_000) / 10_000;
    const otraVez =
      mal > 0 && oneOf(b.resto, ['otra_vez', 'tirar'] as const, 'Qué se hace con las que no') === 'otra_vez';
    if (!aptas) {
      await db.batch([
        igual,
        cambiar(otraVez ? { estado: 'por_reparar', proveedor_id: null, prevista: null } : { estado: 'baja', aptas: 0 }),
        paso(db, x.id, otraVez ? 'otra_vez' : 'baja', resultado, u.id),
      ]);
      return reply<'postAlmacenReparacionesByIdPaso'>(c, { ok: true });
    }
    const almacen_id = optionalId(b.almacen_id, 'Almacén') ?? fail(400, 'Elige en qué almacén se guarda');
    const r = await estadoRepuesto(db, x.repuesto_id, almacen_id, org);
    const entran = leerLotes(b.lotes, r.control, aptas, 'lo que vuelve');
    await comprobarLotes(db, org, [{ repuesto_id: r.id, control: r.control, lotes: entran }]);
    // Las que vuelven a arreglarse siguen aparte y se llevan su parte de lo que ya ha costado.
    const coste = otraVez ? Math.round(((x.coste * aptas) / x.cantidad) * 100) / 100 : x.coste;
    const cantidad = otraVez ? aptas : x.cantidad;
    await db.batch([
      igual,
      cambiar({ estado: 'apta', aptas, almacen_id, cantidad, coste }),
      paso(db, x.id, 'comprobada', resultado, u.id),
      ...(otraVez
        ? [
            db
              .prepare(
                `INSERT INTO reparaciones_material (organizacion_id, repuesto_id, cantidad, orden_id, que_le_pasa,
                   valor, coste, creado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
              )
              .bind(org, x.repuesto_id, mal, x.orden_id, x.que_le_pasa, x.valor, x.coste - coste, u.id),
            paso(db, null, 'otra_vez', resultado, u.id),
          ]
        : []),
      ...sentenciasEntrada(
        db,
        r,
        {
          ...{ almacen_id, cantidad: aptas, precio: precioReparada({ valor: x.valor, cantidad, coste }, aptas) },
          ...{ usuario_id: u.id, comentario: 'Vuelve arreglada', lotes: entran },
        },
        enPrueba(u),
      ),
    ]);
  }
  return reply<'postAlmacenReparacionesByIdPaso'>(c, { ok: true });
});
