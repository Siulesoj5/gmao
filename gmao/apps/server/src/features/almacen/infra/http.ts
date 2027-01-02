import { Hono } from 'hono';
import { codigoDeAlta } from '../../maestros/infra/codigos.ts';
import type { AppEnv } from '../../../env.ts';
import { diaEn } from '../../plan/domain/semana.ts';
import {
  conPermiso,
  enPrueba,
  filtroActivos,
  orgDe,
  requireCatalogoComun,
  requirePermiso,
} from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { exigir } from '../../../shared/simultaneo.ts';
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
  nowStamp,
} from '../../../shared/http.ts';
import { unidadDeLista } from '../../maestros/infra/http.ts';
import { estadisticasPedidos, type PedidoParaEstadistica } from '../../proveedores/domain/estadisticas.ts';
import { comprobarProveedor } from '../../proveedores/infra/http.ts';
import { diasDeCobertura, redondearALote } from '../domain/compra.ts';
import {
  CLASES_ARTICULO,
  desviacionDiaria,
  nivelStock,
  stockSeguridadSugerido,
  TIPOS_ALMACEN,
  Z_NIVEL_SERVICIO_95,
} from '../domain/stock-critico.ts';
import {
  cantidadAPedir,
  consumoDiario,
  hayQuePedir,
  precioMedio,
  puntoDePedido,
  puntoEfectivo,
} from '../domain/valoracion.ts';
import { ajeno } from './ajeno.ts';
import { protegido } from './protegido.ts';
import { consigna } from './consigna.ts';
import { codigos, comprobarCodigoUsado, guardarCodigoAnterior } from './codigos.ts';
import { importancia } from './importancia.ts';
import { precios, sentenciaPrecios } from './precios.ts';
import { cuentas } from './cuentas.ts';
import { cuadro } from './cuadro.ts';
import { analisis } from './analisis.ts';
import { guardarComoEstaba, guardarVersion } from '../../activos/infra/versiones-piezas.ts';
import { equivalentes, equivalentesDe } from './equivalentes.ts';
import { caracteristicas } from './caracteristicas.ts';
import { ciclo } from './ciclo.ts';
import { inventarios, zonaDe } from './inventarios.ts';
import { comprobarParecidos, parecidos } from './parecidos.ts';
import { prevision } from './prevision.ts';
import { juntadosDe, repetidos } from './repetidos.ts';
import { recuentos } from './recuentos.ts';
import { avisarLlegada, avisarRevision, revisiones } from './revisiones.ts';
import { reparaciones } from './reparaciones.ts';
import { ofertasMaterial } from './ofertas.ts';
import { solicitudes } from './solicitudes.ts';
import { traslados } from './traslados.ts';
import { datosTecnicos } from './datos-tecnicos.ts';
import { leerLotes } from '../domain/lotes.ts';
import { comprobarLotes, lotes, loteQueSale, quedaDeLote } from './lotes.ts';
import { comprobarSitio, conMotivo, leerCondiciones, sitio } from './sitio.ts';
import { estadoRepuesto, estadosRepuestos, sentenciasEntrada, sentenciasMovimiento, sinJuntar } from './stock.ts';

type FilaAlmacen = OpResponse<'getAlmacenAlmacenes'>[number];
type FilaRepuesto = OpResponse<'getAlmacenRepuestos'>[number];

/**
 * Almacén de repuestos, consumibles, herramientas e instrumentos (un único catálogo común a todas las
 * organizaciones): almacenes, artículos con sus existencias, entradas y ajustes de inventario, y pedidos a
 * proveedores. Los almacenes, las existencias, los movimientos y los pedidos son de cada organización. Las salidas a
 * órdenes de trabajo van por /api/ordenes/{id}/materiales. Se monta en /api/almacen.
 */
export const almacen = new Hono<AppEnv>();
almacen.use('*', conPermiso('almacen.ver'));
almacen.route('/', datosTecnicos);
almacen.route('/', ciclo);
almacen.route('/', recuentos);
almacen.route('/', inventarios);
almacen.route('/', analisis);
almacen.route('/', cuadro);
almacen.route('/', traslados);
almacen.route('/', solicitudes);
almacen.route('/', ofertasMaterial);
almacen.route('/', revisiones);
almacen.route('/', reparaciones);
almacen.route('/', lotes);
almacen.route('/', prevision);
almacen.route('/', parecidos);
almacen.route('/', repetidos);
almacen.route('/', caracteristicas);
almacen.route('/', equivalentes);
almacen.route('/', sitio);
almacen.route('/', cuentas);
almacen.route('/', precios);
almacen.route('/', importancia);
almacen.route('/', codigos);
almacen.route('/', ajeno);
almacen.route('/', protegido);
almacen.route('/', consigna);

// ─── Almacenes (tabla maestra) ───

/**
 * Los almacenes de la organización. En los de consigna o de terceros las existencias no son propias: no cuentan en el
 * valor del almacén.
 */
almacen.get('/almacenes', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT a.id, a.codigo, a.nombre, a.ubicacion_id, u.nombre AS ubicacion, a.activo, a.tipo, a.propietario_id,
       pr.nombre AS propietario, a.temp_min, a.temp_max, a.peligros,
       (SELECT COUNT(*) FROM existencias e WHERE e.almacen_id = a.id AND e.cantidad != 0) AS articulos,
       CASE WHEN a.tipo = 'propio' THEN COALESCE((SELECT SUM(e.cantidad * r.precio) FROM existencias e
         JOIN repuestos r ON r.id = e.repuesto_id WHERE e.almacen_id = a.id), 0) ELSE 0 END AS valor
     FROM almacenes a LEFT JOIN ubicaciones u ON u.id = a.ubicacion_id LEFT JOIN proveedores pr ON pr.id = a.propietario_id
     WHERE a.organizacion_id = ? ORDER BY a.codigo`,
  )
    .bind(orgDe(c.get('user')))
    .all<Omit<FilaAlmacen, 'peligros'> & { peligros: string }>();
  return reply<'getAlmacenAlmacenes'>(
    c,
    results.map((a) => ({ ...a, peligros: JSON.parse(a.peligros) as FilaAlmacen['peligros'] })),
  );
});

async function camposAlmacen(db: D1Database, b: Record<string, unknown>, org: number) {
  const f = {
    codigo: codigoMaestro(b.codigo),
    nombre: text(b.nombre, 'el nombre', 120),
    ubicacion_id: optionalId(b.ubicacion_id, 'Ubicación'),
    activo: flag(b.activo, true),
    tipo: oneOf(b.tipo ?? 'propio', TIPOS_ALMACEN, 'Tipo de almacén'),
    propietario_id: optionalId(b.propietario_id, 'Propietario'),
    ...leerCondiciones(b),
  };
  if (f.tipo === 'propio') f.propietario_id = null;
  else if (f.propietario_id === null) fail(400, 'Las existencias en consigna o de terceros tienen un propietario');
  await comprobarProveedor(db, f.propietario_id);
  if (
    f.ubicacion_id !== null &&
    !(await db
      .prepare('SELECT 1 FROM ubicaciones WHERE id = ? AND organizacion_id = ?')
      .bind(f.ubicacion_id, org)
      .first())
  )
    fail(400, 'Esa ubicación no existe');
  return f;
}

almacen.post('/almacenes', async (c) => {
  requirePermiso(c, 'maestros.gestionar');
  const org = orgDe(c.get('user'));
  const f = await camposAlmacen(c.env.DB, await readOpBody<'postAlmacenAlmacenes'>(c), org);
  if (await c.env.DB.prepare('SELECT 1 FROM almacenes WHERE codigo = ?').bind(f.codigo).first()) {
    fail(409, `Ya hay un almacén con el código ${f.codigo}`);
  }
  const fila = await c.env.DB.prepare(
    `INSERT INTO almacenes (codigo, nombre, ubicacion_id, activo, tipo, propietario_id, temp_min, temp_max, peligros, organizacion_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
  )
    .bind(...Object.values(f), org)
    .first<{ id: number }>();
  return reply<'postAlmacenAlmacenes'>(c, { id: fila!.id }, 201);
});

almacen.put('/almacenes/:id', async (c) => {
  requirePermiso(c, 'maestros.gestionar');
  const id = param(c);
  const org = orgDe(c.get('user'));
  const f = await camposAlmacen(c.env.DB, await readOpBody<'putAlmacenAlmacenesById'>(c), org);
  if (await c.env.DB.prepare('SELECT 1 FROM almacenes WHERE codigo = ? AND id != ?').bind(f.codigo, id).first()) {
    fail(409, `Ya hay un almacén con el código ${f.codigo}`);
  }
  // Cambiar el dueño del almacén sería cambiar el de todo lo que guarda sin dejar constancia.
  const otroDueno = await c.env.DB.prepare(
    `SELECT 1 FROM almacenes a WHERE a.id = ? AND a.organizacion_id = ? AND (a.tipo <> ? OR a.propietario_id IS NOT ?)
       AND EXISTS (SELECT 1 FROM existencias e WHERE e.almacen_id = a.id AND e.cantidad <> 0)`,
  )
    .bind(id, org, f.tipo, f.propietario_id)
    .first();
  if (otroDueno)
    fail(
      409,
      'Guarda material: para cambiar de quién es, pásalo antes a un almacén del nuevo dueño en «Material de otros»',
    );
  const r = await c.env.DB.prepare(
    `UPDATE almacenes SET codigo = ?, nombre = ?, ubicacion_id = ?, activo = ?, tipo = ?, propietario_id = ?,
       temp_min = ?, temp_max = ?, peligros = ? WHERE id = ? AND organizacion_id = ?`,
  )
    .bind(...Object.values(f), id, org)
    .run();
  if (!r.meta.changes) fail(404, 'Ese almacén no existe');
  return reply<'putAlmacenAlmacenesById'>(c, { ok: true });
});

// ─── Repuestos ───

/** Las existencias y lo reservado cuentan solo en los almacenes y las órdenes de la organización. */
const columnasRepuesto = (org: number) => `r.id, r.codigo, r.descripcion, r.familia, f.nombre AS familia_nombre,
  r.unidad, r.fabricante, r.referencia_fabricante, r.proveedor_id, p.nombre AS proveedor, r.referencia_proveedor,
  r.precio, r.stock_minimo, r.stock_maximo, r.punto_pedido, r.critico, r.notas, r.activo, r.clase, r.epi, r.talla,
  r.vida_meses, r.stock_critico,
  r.proxima_calibracion, r.revisar_al_recibir, r.control,
  COALESCE((SELECT SUM(v.cantidad) FROM revisiones_entrada v JOIN pedido_lineas l ON l.id = v.pedido_linea_id
    JOIN pedidos x ON x.id = l.pedido_id
    WHERE l.repuesto_id = r.id AND x.organizacion_id = ${org} AND v.decidido IS NULL), 0) AS en_revision,
  COALESCE((SELECT SUM(e.cantidad) FROM existencias e JOIN almacenes al ON al.id = e.almacen_id
    WHERE e.repuesto_id = r.id AND al.organizacion_id = ${org}), 0) AS existencias,
  COALESCE((SELECT SUM(e.cantidad) FROM existencias e JOIN almacenes al ON al.id = e.almacen_id
    WHERE e.repuesto_id = r.id AND al.organizacion_id = ${org} AND al.tipo = 'propio'), 0) AS existencias_propias,
  COALESCE((SELECT SUM(MAX(0, x.cantidad - COALESCE((SELECT SUM(-m.cantidad) FROM movimientos m
      WHERE m.orden_id = x.orden_id AND m.repuesto_id = x.repuesto_id), 0)))
    FROM orden_reservas x JOIN ordenes o ON o.id = x.orden_id JOIN activos ao ON ao.id = o.activo_id
    WHERE x.repuesto_id = r.id AND ao.organizacion_id = ${org}
      AND o.estado IN ('pendiente', 'asignada', 'en_curso', 'en_espera')), 0) AS reservado,
  COALESCE((SELECT SUM(MAX(0, l.cantidad - l.recibida)) FROM pedido_lineas l JOIN pedidos x ON x.id = l.pedido_id
    WHERE l.repuesto_id = r.id AND x.organizacion_id = ${org} AND x.estado IN ('pedido', 'parcial')), 0) AS en_camino,
  (SELECT x.id FROM pedido_lineas l JOIN pedidos x ON x.id = l.pedido_id
    WHERE l.repuesto_id = r.id AND x.organizacion_id = ${org} AND x.estado IN ('pedido', 'parcial')
      AND l.recibida < l.cantidad ORDER BY x.fecha_prevista IS NULL, x.fecha_prevista, x.id LIMIT 1) AS pedido_en_camino,
  (SELECT x.fecha_prevista FROM pedido_lineas l JOIN pedidos x ON x.id = l.pedido_id
    WHERE l.repuesto_id = r.id AND x.organizacion_id = ${org} AND x.estado IN ('pedido', 'parcial')
      AND l.recibida < l.cantidad ORDER BY x.fecha_prevista IS NULL, x.fecha_prevista, x.id LIMIT 1) AS llega,
  COALESCE((SELECT e.hueco FROM existencias e JOIN almacenes al ON al.id = e.almacen_id
    WHERE e.repuesto_id = r.id AND al.organizacion_id = ${org} AND e.hueco != ''
    ORDER BY e.cantidad DESC LIMIT 1), '') AS hueco`;
const DESDE_REPUESTO = `FROM repuestos r LEFT JOIN familias_repuesto f ON f.codigo = r.familia
  LEFT JOIN proveedores p ON p.id = r.proveedor_id`;

type FilaBase = Omit<FilaRepuesto, 'punto_efectivo' | 'a_pedir' | 'cantidad_sugerida' | 'valor' | 'nivel'>;

/**
 * Para pedir cuenta lo disponible: las existencias menos lo reservado para órdenes abiertas y aún no sacado. El valor
 * es el de las existencias propias (no las de consigna ni las de terceros).
 */
const completar = (r: FilaBase): FilaRepuesto => {
  const disponible = { ...r, existencias: r.existencias - r.reservado };
  return {
    ...r,
    punto_efectivo: puntoEfectivo(r),
    a_pedir: hayQuePedir(disponible),
    cantidad_sugerida: cantidadAPedir(disponible),
    valor: Math.round(r.existencias_propias * r.precio * 100) / 100,
    nivel: nivelStock({ ...r, disponible: disponible.existencias }),
  };
};

almacen.get('/repuestos', async (c) => {
  const activoId = Number(c.req.query('activo_id')) || null;
  const clase = c.req.query('clase');
  if (clase && !(CLASES_ARTICULO as readonly string[]).includes(clase)) fail(400, 'Clase no válida');
  const { results } = await c.env.DB.prepare(
    `SELECT ${columnasRepuesto(orgDe(c.get('user')))} ${DESDE_REPUESTO}
     WHERE (? IS NULL OR r.id IN (SELECT repuesto_id FROM repuestos_activos WHERE activo_id = ?))
       AND (? IS NULL OR r.clase = ?)
     ORDER BY r.codigo`,
  )
    .bind(activoId, activoId, clase ?? null, clase ?? null)
    .all<FilaBase>();
  const filas = results.map(completar);
  return reply<'getAlmacenRepuestos'>(c, c.req.query('a_pedir') === '1' ? filas.filter((r) => r.a_pedir) : filas);
});

/** Un repuesto con sus existencias por almacén, sus movimientos, en qué máquinas va y su consumo. */
almacen.get('/repuestos/:id', async (c) => {
  const id = param(c);
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const r =
    (await db
      .prepare(
        `SELECT ${columnasRepuesto(org)}, r.parecido_motivo, p.plazo_entrega_dias ${DESDE_REPUESTO} WHERE r.id = ?`,
      )
      .bind(id)
      .first<FilaBase & { plazo_entrega_dias: number | null; parecido_motivo: string }>()) ??
    fail(404, 'Ese repuesto no existe');
  const [existencias, movimientos, maquinas, porDia, juntados] = await Promise.all([
    db
      .prepare(
        `SELECT a.id AS almacen_id, a.codigo AS almacen_codigo, a.nombre AS almacen, a.tipo AS almacen_tipo,
           COALESCE(e.cantidad, 0) AS cantidad, COALESCE(e.hueco, '') AS hueco
         FROM almacenes a LEFT JOIN existencias e ON e.almacen_id = a.id AND e.repuesto_id = ?
         WHERE a.organizacion_id = ? AND (a.activo = 1 OR e.cantidad != 0) ORDER BY a.codigo`,
      )
      .bind(id, org)
      .all<OpResponse<'getAlmacenRepuestosById'>['por_almacen'][number]>(),
    listarMovimientos(db, org, { repuestoId: id }),
    db
      .prepare(
        `SELECT a.id AS activo_id, a.codigo, a.nombre, ra.cantidad, ra.posicion FROM repuestos_activos ra
         JOIN activos a ON a.id = ra.activo_id WHERE ra.repuesto_id = ? AND ${filtroActivos(u)} ORDER BY a.codigo`,
      )
      .bind(id)
      .all<OpResponse<'getAlmacenRepuestosById'>['maquinas'][number]>(),
    // Lo que ha salido cada día del último año (sin las devoluciones), para el consumo medio y su variación.
    db
      .prepare(
        `SELECT substr(m.creado, 1, 10) AS dia, SUM(-m.cantidad) AS salidas FROM movimientos m
         JOIN almacenes al ON al.id = m.almacen_id
         WHERE m.repuesto_id = ? AND al.organizacion_id = ? AND m.tipo IN ('salida', 'devolucion')
           AND m.creado >= datetime('now', '-365 days')
         GROUP BY dia`,
      )
      .bind(id, org)
      .all<{ dia: string; salidas: number }>(),
    juntadosDe(db, id),
  ]);
  const { plazo_entrega_dias, parecido_motivo, ...base } = r;
  const salidas = porDia.results.reduce((s, d) => s + d.salidas, 0);
  const diario = consumoDiario(salidas);
  const sigma = desviacionDiaria(porDia.results.map((d) => d.salidas));
  return reply<'getAlmacenRepuestosById'>(c, {
    ...completar(base),
    parecido_motivo,
    ...juntados,
    por_almacen: existencias.results,
    movimientos,
    maquinas: maquinas.results,
    consumo_12_meses: salidas,
    plazo_entrega_dias,
    punto_pedido_sugerido:
      plazo_entrega_dias !== null && diario > 0 ? puntoDePedido(diario, plazo_entrega_dias, r.stock_minimo) : null,
    stock_seguridad_sugerido:
      plazo_entrega_dias !== null && sigma > 0
        ? stockSeguridadSugerido(Z_NIVEL_SERVICIO_95, sigma, plazo_entrega_dias)
        : null,
  });
});

/** `unidadActual`: la que ya tiene el repuesto, que se respeta aunque no esté en la tabla de unidades. */
async function camposRepuesto(db: D1Database, b: Record<string, unknown>, unidadActual?: string) {
  const f = leerCamposRepuesto(b);
  if (f.familia && !(await db.prepare('SELECT 1 FROM familias_repuesto WHERE codigo = ?').bind(f.familia).first())) {
    fail(400, 'Esa familia no existe');
  }
  if (f.epi && !(await db.prepare('SELECT 1 FROM epis WHERE codigo = ?').bind(f.epi).first()))
    fail(400, 'Ese EPI no está en la lista');
  await comprobarProveedor(db, f.proveedor_id);
  f.unidad = (await unidadDeLista(db, f.unidad, unidadActual ? [unidadActual] : [])) || 'ud';
  return f;
}

/** Los campos de un repuesto, sin mirar en la base de datos si la familia, el proveedor y la unidad existen. */
export function leerCamposRepuesto(b: Record<string, unknown>) {
  const familia = optionalText(b.familia, 20) || null;
  const proveedor_id = optionalId(b.proveedor_id, 'Proveedor');
  const stock_minimo = optionalNumber(b.stock_minimo, 'Stock mínimo', 0, 1_000_000) ?? 0;
  const stock_maximo = optionalNumber(b.stock_maximo, 'Stock máximo', 0, 1_000_000);
  if (stock_maximo !== null && stock_maximo < stock_minimo)
    fail(400, 'El stock máximo no puede ser menor que el mínimo');
  const punto_pedido = optionalNumber(b.punto_pedido, 'Punto de pedido', 0, 1_000_000);
  if (stock_maximo !== null && punto_pedido !== null && punto_pedido > stock_maximo)
    fail(400, 'El punto de pedido no puede ser mayor que el stock máximo');
  const clase = oneOf(b.clase ?? 'repuesto', CLASES_ARTICULO, 'Clase');
  const vida = optionalNumber(b.vida_meses, 'Cada cuántos meses se cambia', 1, 240);
  if (vida !== null && !Number.isInteger(vida)) fail(400, 'Los meses van sin decimales');
  return {
    codigo: codigoMaestro(b.codigo, 40),
    descripcion: text(b.descripcion, 'la descripción', 200),
    familia,
    unidad: optionalText(b.unidad, 20),
    fabricante: optionalText(b.fabricante, 120),
    referencia_fabricante: optionalText(b.referencia_fabricante, 80),
    proveedor_id,
    referencia_proveedor: optionalText(b.referencia_proveedor, 80),
    stock_minimo,
    stock_maximo,
    punto_pedido,
    critico: flag(b.critico, false),
    notas: optionalText(b.notas, 2000),
    activo: flag(b.activo, true),
    clase,
    epi: clase === 'epi' ? optionalText(b.epi, 40) || null : null,
    talla: clase === 'epi' ? optionalText(b.talla, 20) : '',
    vida_meses: clase === 'epi' ? vida : null,
    stock_critico: optionalNumber(b.stock_critico, 'Stock crítico', 0, 1_000_000) ?? 0,
    proxima_calibracion: optionalDate(b.proxima_calibracion, 'Próxima calibración'),
    revisar_al_recibir: flag(b.revisar_al_recibir, false),
  };
}

/**
 * El proveedor que se pone en la ficha del repuesto es su habitual en la lista de proveedores del repuesto: si ya
 * estaba, pasa a ser el habitual; si no, se añade con la marca y las referencias de la ficha.
 */
async function sincronizarHabitual(
  db: D1Database,
  id: number,
  f: { proveedor_id: number | null; fabricante: string; referencia_fabricante: string; referencia_proveedor: string },
): Promise<void> {
  if (f.proveedor_id === null) return;
  const ya = await db
    .prepare(
      'SELECT id FROM repuesto_proveedores WHERE repuesto_id = ? AND proveedor_id = ? ORDER BY habitual DESC LIMIT 1',
    )
    .bind(id, f.proveedor_id)
    .first<{ id: number }>();
  const marcar = ya
    ? db
        .prepare('UPDATE repuesto_proveedores SET habitual = 1, referencia_proveedor = ? WHERE id = ?')
        .bind(f.referencia_proveedor, ya.id)
    : db
        .prepare(
          `INSERT INTO repuesto_proveedores (repuesto_id, proveedor_id, marca, referencia_fabricante,
             referencia_proveedor, habitual) VALUES (?, ?, ?, ?, ?, 1)`,
        )
        .bind(id, f.proveedor_id, f.fabricante, f.referencia_fabricante, f.referencia_proveedor);
  await db.batch([db.prepare('UPDATE repuesto_proveedores SET habitual = 0 WHERE repuesto_id = ?').bind(id), marcar]);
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
  'clase',
  'epi',
  'talla',
  'vida_meses',
  'stock_critico',
  'proxima_calibracion',
  'revisar_al_recibir',
] as const;

almacen.post('/repuestos', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  requireCatalogoComun(c);
  const b = await readOpBody<'postAlmacenRepuestos'>(c);
  const cod = await codigoDeAlta(c.env.DB, orgDe(c.get('user')), 'repuesto', b.codigo);
  let f = await camposRepuesto(c.env.DB, { ...b, codigo: cod.provisional as string });
  if (await c.env.DB.prepare('SELECT 1 FROM repuestos WHERE codigo = ?').bind(f.codigo).first()) {
    fail(409, `Ya hay un repuesto con el código ${f.codigo}`);
  }
  if (b.codigo) await comprobarCodigoUsado(c.env.DB, f.codigo);
  await referenciaLibre(c.env.DB, f);
  // Un código automático no dice nada de la pieza: solo se compara el que se ha escrito.
  const motivo = await comprobarParecidos(c.env.DB, b.codigo ? f : { ...f, codigo: '' }, b.parecido_motivo);
  const precio = optionalNumber(b.precio, 'Precio', 0, 1_000_000) ?? 0;
  f = await cod.dar(f);
  const fila = await c.env.DB.prepare(
    `INSERT INTO repuestos (${CAMPOS_REPUESTO.join(', ')}, precio, parecido_motivo)
     VALUES (${CAMPOS_REPUESTO.map(() => '?').join(', ')}, ?, ?) RETURNING id`,
  )
    .bind(...CAMPOS_REPUESTO.map((k) => f[k]), precio, motivo)
    .first<{ id: number }>();
  await sincronizarHabitual(c.env.DB, fila!.id, f);
  return reply<'postAlmacenRepuestos'>(c, { id: fila!.id }, 201);
});

/** El precio medio no se cambia aquí: lo calculan las entradas. */
almacen.put('/repuestos/:id', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  requireCatalogoComun(c);
  const id = param(c);
  const actual =
    (await c.env.DB.prepare('SELECT unidad, codigo FROM repuestos WHERE id = ?')
      .bind(id)
      .first<{ unidad: string; codigo: string }>()) ?? fail(404, 'Ese repuesto no existe');
  const f = await camposRepuesto(c.env.DB, await readOpBody<'putAlmacenRepuestosById'>(c), actual.unidad);
  if (await c.env.DB.prepare('SELECT 1 FROM repuestos WHERE codigo = ? AND id != ?').bind(f.codigo, id).first()) {
    fail(409, `Ya hay un repuesto con el código ${f.codigo}`);
  }
  const otroCodigo = f.codigo !== actual.codigo;
  if (otroCodigo) await comprobarCodigoUsado(c.env.DB, f.codigo, id);
  await referenciaLibre(c.env.DB, f, id);
  if (f.activo) await sinJuntar(c.env.DB, id);
  const r = await c.env.DB.prepare(
    `UPDATE repuestos SET ${CAMPOS_REPUESTO.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`,
  )
    .bind(...CAMPOS_REPUESTO.map((k) => f[k]), id)
    .run();
  if (!r.meta.changes) fail(404, 'Ese repuesto no existe');
  if (otroCodigo) await guardarCodigoAnterior(c.env.DB, id, actual.codigo, c.get('user').id).run();
  await sincronizarHabitual(c.env.DB, id, f);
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
  const u = c.get('user');
  const { results: visibles } = await db
    .prepare(`SELECT a.id FROM activos a WHERE a.id IN (SELECT value FROM json_each(?)) AND ${filtroActivos(u)}`)
    .bind(JSON.stringify(filas.map((m) => m.activo_id)))
    .all<{ id: number }>();
  if (filas.some((m) => !visibles.some((a) => a.id === m.activo_id))) fail(400, 'Esa máquina no existe');
  const { results: tenian } = await db
    .prepare(
      `SELECT x.activo_id AS id FROM repuestos_activos x JOIN activos a ON a.id = x.activo_id
       WHERE x.repuesto_id = ? AND ${filtroActivos(u)}`,
    )
    .bind(id)
    .all<{ id: number }>();
  const tocan = [...tenian.map((x) => x.id), ...filas.map((m) => m.activo_id)];
  const version = {
    desde: new Date().toISOString().slice(0, 10),
    motivo: 'Desde la ficha del repuesto',
    usuario: u.id,
  };
  // Solo se cambia la lista de las máquinas de esta organización; las de las otras se quedan como están. Las que siguen
  // conservan su posición y su función en la lista de piezas de la máquina.
  await db.batch([
    guardarComoEstaba(db, tocan),
    db
      .prepare(
        `DELETE FROM repuestos_activos WHERE repuesto_id = ?
           AND activo_id IN (SELECT a.id FROM activos a WHERE ${filtroActivos(u)})
           AND activo_id NOT IN (SELECT value FROM json_each(?))`,
      )
      .bind(id, JSON.stringify(filas.map((m) => m.activo_id))),
    ...filas.map((m) =>
      db
        .prepare(
          `INSERT INTO repuestos_activos (repuesto_id, activo_id, cantidad) VALUES (?, ?, ?)
           ON CONFLICT (repuesto_id, activo_id) DO UPDATE SET cantidad = excluded.cantidad`,
        )
        .bind(id, m.activo_id, m.cantidad),
    ),
    guardarVersion(db, tocan, version),
  ]);
  return reply<'putAlmacenRepuestosByIdMaquinas'>(c, { ok: true });
});

// ─── Movimientos ───

type FilaMovimiento = OpResponse<'getAlmacenMovimientos'>[number];

async function listarMovimientos(
  db: D1Database,
  org: number,
  f: { repuestoId?: number; ordenId?: number },
): Promise<FilaMovimiento[]> {
  // Cada filtro solo si se pide: con «(? IS NULL OR …)» la base de datos no usa los índices y lee todos los movimientos.
  const where = ['a.organizacion_id = ?'];
  const args = [org];
  if (f.repuestoId) {
    where.push('m.repuesto_id = ?');
    args.push(f.repuestoId);
  }
  if (f.ordenId) {
    where.push('m.orden_id = ?');
    args.push(f.ordenId);
  }
  const { results } = await db
    .prepare(
      `SELECT m.id, m.creado, m.tipo, m.cantidad, m.precio, m.repuesto_id, r.codigo AS repuesto_codigo,
         r.descripcion AS repuesto, r.unidad, m.almacen_id, a.codigo AS almacen, m.orden_id, m.pedido_id,
         u.nombre AS usuario, m.usuario_id, m.comentario, m.recuento_id, m.corrige_id, l.codigo AS lote,
         EXISTS (SELECT 1 FROM movimientos y WHERE y.corrige_id = m.id) AS corregido
       FROM movimientos m JOIN repuestos r ON r.id = m.repuesto_id JOIN almacenes a ON a.id = m.almacen_id
       LEFT JOIN usuarios u ON u.id = m.usuario_id LEFT JOIN lotes l ON l.id = m.lote_id
       WHERE ${where.join(' AND ')} ORDER BY m.id DESC LIMIT 300`,
    )
    .bind(...args)
    .all<FilaMovimiento>();
  return results;
}

almacen.get('/movimientos', async (c) =>
  reply<'getAlmacenMovimientos'>(
    c,
    await listarMovimientos(c.env.DB, orgDe(c.get('user')), {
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
  const r = await estadoRepuesto(db, Number(b.repuesto_id), Number(b.almacen_id), orgDe(c.get('user')));
  const comentario = optionalText(b.comentario, 300);
  const base = { almacen_id: Number(b.almacen_id), usuario_id: c.get('user').id, comentario };
  if (tipo === 'entrada') {
    const cantidad = optionalNumber(b.cantidad, 'Cantidad', 0.001, 1_000_000) ?? fail(400, 'Falta la cantidad');
    const precio = optionalNumber(b.precio, 'Precio', 0, 1_000_000) ?? r.precio;
    const entran = leerLotes(b.lotes, r.control, cantidad, 'lo que entra');
    await comprobarLotes(db, orgDe(c.get('user')), [{ repuesto_id: r.id, control: r.control, lotes: entran }]);
    const porQue = await comprobarSitio(
      ...([db, orgDe(c.get('user')), base.almacen_id, [{ repuesto_id: r.id, cantidad }], b.sitio_motivo] as const),
    );
    base.comentario = conMotivo(comentario, porQue(r.id));
    await db.batch(sentenciasEntrada(db, r, { ...base, cantidad, precio, lotes: entran }, enPrueba(c.get('user'))));
  } else {
    const contado = optionalNumber(b.cantidad, 'Cantidad contada', 0, 1_000_000) ?? fail(400, 'Falta la cantidad');
    // Si se lleva por lotes, se cuenta un lote, o lo que no tiene ninguno.
    const lote_id =
      r.control === 'no' ? null : await loteQueSale(db, orgDe(c.get('user')), r, base.almacen_id, b.lote_id, 0, false);
    const habia = lote_id === null ? r.enAlmacen - r.enLotes : await quedaDeLote(db, lote_id, base.almacen_id);
    if (r.control === 'serie' && lote_id !== null && contado > 1) fail(400, 'Con número de serie solo hay una');
    const diferencia = Math.round((contado - habia) * 10_000) / 10_000;
    if (diferencia === 0) fail(400, 'Lo contado coincide con lo que había: no hay nada que ajustar');
    await db.batch(
      sentenciasMovimiento(db, {
        ...base,
        repuesto_id: r.id,
        tipo: 'ajuste',
        cantidad: diferencia,
        precio: r.precio,
        lote_id,
      }),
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
  x.fecha_prevista, x.fecha_recepcion, x.incidencia, x.notas, x.creado, u.nombre AS creado_por, x.creado_por AS creado_por_id,
  COALESCE((SELECT ROUND(SUM(l.cantidad * l.precio), 2) FROM pedido_lineas l WHERE l.pedido_id = x.id), 0) AS importe,
  (SELECT COUNT(*) FROM pedido_lineas l WHERE l.pedido_id = x.id) AS lineas_total,
  (SELECT COUNT(*) FROM pedido_lineas l WHERE l.pedido_id = x.id AND l.recibida >= l.cantidad) AS lineas_recibidas,
  COALESCE((SELECT group_concat(d, ', ') FROM (SELECT r.descripcion AS d FROM pedido_lineas l
    JOIN repuestos r ON r.id = l.repuesto_id WHERE l.pedido_id = x.id ORDER BY l.id LIMIT 2)), '') AS resumen`;
/** En qué lo vende ese proveedor: mientras es un borrador, lo de ahora; después, lo que se guardó al enviarlo. */
const VENDE = (columna: string) => `(SELECT ${columna} FROM repuesto_proveedores v WHERE v.repuesto_id = l.repuesto_id
  AND v.proveedor_id = x.proveedor_id AND v.envase <> '' AND v.lote <> 1 ORDER BY (v.precio IS l.precio) DESC, v.habitual DESC, v.id LIMIT 1)`;
const ENVASE = `CASE WHEN x.estado = 'borrador' THEN COALESCE(${VENDE('v.envase')}, '') ELSE l.envase END AS envase,
  CASE WHEN x.estado = 'borrador' THEN ${VENDE('v.lote')} ELSE l.por_envase END AS por_envase`;
const DESDE_PEDIDO = `FROM pedidos x JOIN proveedores p ON p.id = x.proveedor_id
  LEFT JOIN usuarios u ON u.id = x.creado_por`;

almacen.get('/pedidos', async (c) => {
  const proveedorId = Number(c.req.query('proveedor_id')) || null;
  const { results } = await c.env.DB.prepare(
    `SELECT ${COLUMNAS_PEDIDO} ${DESDE_PEDIDO} WHERE x.organizacion_id = ? AND (? IS NULL OR x.proveedor_id = ?)
     ORDER BY x.id DESC LIMIT 300`,
  )
    .bind(orgDe(c.get('user')), proveedorId, proveedorId)
    .all<OpResponse<'getAlmacenPedidos'>[number]>();
  return reply<'getAlmacenPedidos'>(c, results);
});

async function buscarPedido(db: D1Database, id: number, org: number): Promise<Pedido> {
  const p =
    (await db
      .prepare(`SELECT ${COLUMNAS_PEDIDO} ${DESDE_PEDIDO} WHERE x.id = ? AND x.organizacion_id = ?`)
      .bind(id, org)
      .first<Omit<Pedido, 'lineas'>>()) ?? fail(404, 'Ese pedido no existe');
  const { results } = await db
    .prepare(
      `SELECT l.id, l.repuesto_id, r.codigo AS repuesto_codigo, r.descripcion AS repuesto, r.unidad, l.cantidad,
         l.precio, l.recibida, l.devuelta, r.revisar_al_recibir AS revisar, r.control,
         ${ENVASE},
         COALESCE((SELECT SUM(v.cantidad) FROM revisiones_entrada v WHERE v.pedido_linea_id = l.id
           AND v.decidido IS NULL), 0) AS en_revision,
         (SELECT s.solicitud_id FROM solicitud_compra_lineas s WHERE s.id = l.solicitud_linea_id) AS solicitud_id
       FROM pedido_lineas l JOIN pedidos x ON x.id = l.pedido_id JOIN repuestos r ON r.id = l.repuesto_id
       WHERE l.pedido_id = ? ORDER BY l.id`,
    )
    .bind(id)
    .all<Pedido['lineas'][number]>();
  return { ...p, lineas: results };
}

almacen.get('/pedidos/:id', async (c) =>
  reply<'getAlmacenPedidosById'>(c, await buscarPedido(c.env.DB, param(c), orgDe(c.get('user')))),
);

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
  // En una sola consulta: D1 limita las consultas de cada petición (50 en el plan gratuito) y un pedido puede tener más líneas.
  const { results: conPrecio } = await db
    .prepare('SELECT id, precio FROM repuestos WHERE id IN (SELECT value FROM json_each(?))')
    .bind(JSON.stringify(lineas.map((l) => l.repuesto_id)))
    .all<{ id: number; precio: number }>();
  const precios = new Map(conPrecio.map((r) => [r.id, r.precio]));
  if (lineas.some((l) => !precios.has(l.repuesto_id))) fail(400, 'Ese repuesto no existe');
  const pedido = await db
    .prepare(
      `INSERT INTO pedidos (proveedor_id, referencia, fecha_prevista, notas, creado_por, organizacion_id)
       VALUES (?, ?, ?, ?, ?, ?) RETURNING id`,
    )
    .bind(
      proveedorId,
      optionalText(b.referencia, 60),
      optionalDate(b.fecha_prevista, 'Fecha prevista'),
      optionalText(b.notas, 2000),
      c.get('user').id,
      orgDe(c.get('user')),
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
  const p = await buscarPedido(db, param(c), orgDe(c.get('user')));
  const b = await readOpBody<'postAlmacenPedidosByIdAcciones'>(c);
  const accion = oneOf(b.accion, ['enviar', 'cancelar'] as const, 'Acción');
  const hoy = optionalDate(b.fecha, 'Fecha') ?? new Date().toISOString().slice(0, 10);
  if (accion === 'enviar') {
    if (p.estado !== 'borrador') fail(409, 'Solo se envían los pedidos en borrador');
    await db.batch([
      db
        .prepare(
          `UPDATE pedidos SET estado = 'pedido', fecha_pedido = ?, fecha_prevista = COALESCE(fecha_prevista,
           (SELECT date(?, '+' || plazo_entrega_dias || ' days') FROM proveedores WHERE id = pedidos.proveedor_id))
         WHERE id = ?`,
        )
        .bind(hoy, hoy, p.id),
      db
        .prepare(
          `UPDATE pedido_lineas AS l SET envase = COALESCE(${VENDE('v.envase')}, ''), por_envase = ${VENDE('v.lote')}
           FROM pedidos x WHERE x.id = l.pedido_id AND x.id = ?`,
        )
        .bind(p.id),
    ]);
  } else {
    if (!['borrador', 'pedido'].includes(p.estado)) fail(409, 'Solo se cancela un pedido del que no ha llegado nada');
    await db.prepare("UPDATE pedidos SET estado = 'cancelado' WHERE id = ?").bind(p.id).run();
  }
  return reply<'postAlmacenPedidosByIdAcciones'>(c, { ok: true });
});

/**
 * Lo que ha llegado: entra en el almacén elegido (con su precio en el precio medio) y se apunta en cada línea. Lo que
 * hay que revisar antes de usarlo se queda aparte y no cuenta en las existencias (ver revisiones.ts).
 */
almacen.post('/pedidos/:id/recepcion', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const p = await buscarPedido(db, param(c), orgDe(c.get('user')));
  if (!['pedido', 'parcial'].includes(p.estado)) fail(409, 'Solo se recibe un pedido enviado');
  const b = await readOpBody<'postAlmacenPedidosByIdRecepcion'>(c);
  const almacenId = optionalId(b.almacen_id, 'Almacén') ?? fail(400, 'Elige el almacén');
  if (!Array.isArray(b.lineas)) fail(400, 'Faltan las líneas recibidas');
  const fecha = optionalDate(b.fecha, 'Fecha de recepción') ?? new Date().toISOString().slice(0, 10);
  // Si la misma recepción llega dos veces (dos personas, o un reintento sin conexión), la segunda no entra en el almacén.
  const stmts: D1PreparedStatement[] = [
    exigir(
      db,
      `(SELECT estado FROM pedidos WHERE id = ?1) = ?2
       AND (SELECT round(COALESCE(SUM(recibida), 0), 4) FROM pedido_lineas WHERE pedido_id = ?1) = ?3`,
      p.id,
      p.estado,
      Math.round(p.lineas.reduce((s, l) => s + l.recibida, 0) * 10_000) / 10_000,
    ),
  ];
  const estados = await estadosRepuestos(
    db,
    p.lineas.map((l) => l.repuesto_id),
    almacenId,
    orgDe(c.get('user')),
  );
  const recibidas = new Map(p.lineas.map((l) => [l.id, l.recibida]));
  const porQue = await comprobarSitio(
    ...([db, orgDe(c.get('user')), almacenId] as const),
    b.lineas.flatMap((r) => {
      const l = p.lineas.find((x) => x.id === Number(r?.linea_id));
      return l && Number(r.cantidad) > 0 ? [{ repuesto_id: l.repuesto_id, cantidad: Number(r.cantidad) }] : [];
    }),
    b.sitio_motivo,
  );
  const incidencia = optionalText(b.incidencia, 500);
  let porRevisar = 0;
  const conLotes: Parameters<typeof comprobarLotes>[2] = [];
  for (const r of b.lineas) {
    const linea = p.lineas.find((l) => l.id === Number(r?.linea_id)) ?? fail(400, 'Esa línea no es de este pedido');
    const cantidad = optionalNumber(r?.cantidad, 'Cantidad recibida', 0, 1_000_000) ?? 0;
    if (!cantidad) continue;
    recibidas.set(linea.id, (recibidas.get(linea.id) ?? 0) + cantidad);
    if (recibidas.get(linea.id)! > linea.cantidad && !incidencia)
      fail(
        400,
        `De ${linea.repuesto_codigo} ha llegado más de lo pedido: explica en la incidencia qué se hace con ello`,
      );
    stmts.push(
      db.prepare('UPDATE pedido_lineas SET recibida = round(recibida + ?, 4) WHERE id = ?').bind(cantidad, linea.id),
    );
    if (r.revisar === true || linea.revisar) {
      porRevisar++;
      stmts.push(
        db
          .prepare(
            'INSERT INTO revisiones_entrada (pedido_linea_id, almacen_id, cantidad, recibido_por) VALUES (?, ?, ?, ?)',
          )
          .bind(linea.id, almacenId, cantidad, c.get('user').id),
      );
      continue;
    }
    // Con varias líneas del mismo repuesto, el precio medio se va encadenando.
    const e = estados.get(linea.repuesto_id) ?? fail(400, 'Ese repuesto no existe');
    const entran = leerLotes(r.lotes, e.control, cantidad, linea.repuesto_codigo);
    conLotes.push({ repuesto_id: e.id, control: e.control, lotes: entran });
    stmts.push(
      ...sentenciasEntrada(
        db,
        e,
        {
          almacen_id: almacenId,
          cantidad,
          lotes: entran,
          precio: linea.precio,
          pedido_id: p.id,
          usuario_id: c.get('user').id,
          comentario: conMotivo(`Pedido ${p.referencia || p.id}`, porQue(linea.repuesto_id)),
        },
        enPrueba(c.get('user')),
      ),
      avisarLlegada(db, linea.id, cantidad, linea.repuesto, c.get('user').id),
    );
    estados.set(linea.repuesto_id, {
      ...e,
      precio: precioMedio(e.total, e.precio, cantidad, linea.precio),
      total: e.total + cantidad,
    });
  }
  if (stmts.length === 1) fail(400, 'No has indicado nada recibido');
  await comprobarLotes(db, orgDe(c.get('user')), conLotes);
  const completo = p.lineas.every((l) => (recibidas.get(l.id) ?? 0) >= l.cantidad);
  if (porRevisar) stmts.push(...avisarRevision(db, orgDe(c.get('user')), p.id, c.get('user').id));
  stmts.push(
    db
      .prepare(
        `UPDATE pedidos SET estado = ?, fecha_recepcion = ?,
           incidencia = CASE WHEN ? = '' THEN incidencia ELSE trim(incidencia || ' ' || ?) END WHERE id = ?`,
      )
      .bind(completo ? 'recibido' : 'parcial', fecha, incidencia, incidencia, p.id),
  );
  await db.batch(stmts);
  return reply<'postAlmacenPedidosByIdRecepcion'>(c, {
    ok: true,
    estado: completo ? 'recibido' : 'parcial',
    por_revisar: porRevisar,
  });
});

// ─── Proveedores del repuesto, equivalentes y lista de compra ───

type Opcion = OpResponse<'getAlmacenRepuestosByIdProveedores'>[number];

/**
 * Las opciones de compra de unos repuestos: cada proveedor con su marca, sus referencias, su precio, su plazo (el
 * propio o el pactado con el proveedor), su lote, si llega a tiempo y lo último que se le pagó por ese repuesto en esta
 * organización.
 */
async function opcionesDe(db: D1Database, org: number, repuestos: readonly number[]): Promise<Map<number, Opcion[]>> {
  const porRepuesto = new Map<number, Opcion[]>();
  if (!repuestos.length) return porRepuesto;
  const { results } = await db
    .prepare(
      `SELECT rp.id, rp.repuesto_id, rp.proveedor_id, p.nombre AS proveedor, rp.marca, rp.referencia_fabricante,
         rp.referencia_proveedor, rp.precio, COALESCE(rp.plazo_dias, p.plazo_entrega_dias) AS plazo_dias,
         rp.plazo_dias AS plazo_propio, rp.lote, rp.envase, rp.habitual,
         (SELECT l.precio FROM pedido_lineas l JOIN pedidos x ON x.id = l.pedido_id
           WHERE l.repuesto_id = rp.repuesto_id AND x.proveedor_id = rp.proveedor_id AND x.organizacion_id = ?
             AND x.estado IN ('pedido', 'parcial', 'recibido') ORDER BY x.fecha_pedido DESC, x.id DESC LIMIT 1)
           AS ultimo_precio,
         (SELECT x.fecha_pedido FROM pedido_lineas l JOIN pedidos x ON x.id = l.pedido_id
           WHERE l.repuesto_id = rp.repuesto_id AND x.proveedor_id = rp.proveedor_id AND x.organizacion_id = ?
             AND x.estado IN ('pedido', 'parcial', 'recibido') ORDER BY x.fecha_pedido DESC, x.id DESC LIMIT 1)
           AS ultima_compra
       FROM repuesto_proveedores rp JOIN proveedores p ON p.id = rp.proveedor_id
       WHERE rp.repuesto_id IN (${repuestos.map(() => '?').join(', ')}) AND p.activo = 1
       ORDER BY rp.habitual DESC, rp.precio IS NULL, rp.precio, rp.id`,
    )
    .bind(org, org, ...repuestos)
    .all<Omit<Opcion, 'habitual' | 'a_tiempo_pct'> & { repuesto_id: number; habitual: number }>();
  const aTiempo = await aTiempoPorProveedor(db, org, [...new Set(results.map((r) => r.proveedor_id))]);
  for (const { repuesto_id, habitual, ...o } of results) {
    const lista = porRepuesto.get(repuesto_id) ?? [];
    lista.push({ ...o, habitual: habitual === 1, a_tiempo_pct: aTiempo.get(o.proveedor_id) ?? null });
    porRepuesto.set(repuesto_id, lista);
  }
  return porRepuesto;
}

/** Porcentaje de pedidos que llegaron en fecha, por proveedor (con las mismas cuentas que su ficha). */
async function aTiempoPorProveedor(db: D1Database, org: number, ids: readonly number[]) {
  const fuera = new Map<number, number | null>();
  if (!ids.length) return fuera;
  const { results } = await db
    .prepare(
      `SELECT proveedor_id, estado, fecha_pedido, fecha_prevista, fecha_recepcion, 0 AS importe, incidencia
       FROM pedidos WHERE organizacion_id = ? AND proveedor_id IN (${ids.map(() => '?').join(', ')})`,
    )
    .bind(org, ...ids)
    .all<PedidoParaEstadistica & { proveedor_id: number }>();
  for (const id of ids) {
    fuera.set(id, estadisticasPedidos(results.filter((p) => p.proveedor_id === id)).a_tiempo_pct);
  }
  return fuera;
}

async function existeRepuesto(db: D1Database, id: number) {
  if (!(await db.prepare('SELECT 1 FROM repuestos WHERE id = ?').bind(id).first())) fail(404, 'Ese repuesto no existe');
}

almacen.get('/repuestos/:id/proveedores', async (c) => {
  const id = param(c);
  await existeRepuesto(c.env.DB, id);
  const mapa = await opcionesDe(c.env.DB, orgDe(c.get('user')), [id]);
  return reply<'getAlmacenRepuestosByIdProveedores'>(c, mapa.get(id) ?? []);
});

/**
 * La lista de proveedores del repuesto, entera (sustituye a la anterior). Si no se marca ninguno como habitual, lo es
 * el primero. El habitual se copia en el repuesto (proveedor y su referencia), que es lo que usa el resto del almacén.
 */
almacen.put('/repuestos/:id/proveedores', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  requireCatalogoComun(c);
  const id = param(c);
  const db = c.env.DB;
  await existeRepuesto(db, id);
  const b = await readOpBody<'putAlmacenRepuestosByIdProveedores'>(c);
  if (!Array.isArray(b.proveedores)) fail(400, 'Falta la lista de proveedores');
  const filas = b.proveedores.map((p) => ({
    proveedor_id: optionalId(p?.proveedor_id, 'Proveedor') ?? fail(400, 'Falta el proveedor'),
    marca: optionalText(p?.marca, 120),
    referencia_fabricante: optionalText(p?.referencia_fabricante, 80),
    referencia_proveedor: optionalText(p?.referencia_proveedor, 80),
    precio: optionalNumber(p?.precio, 'Precio', 0, 1_000_000),
    plazo_dias: optionalNumber(p?.plazo_dias, 'Plazo', 0, 3650),
    lote: optionalNumber(p?.lote, 'Lote', 0.001, 1_000_000) ?? 1,
    envase: optionalText(p?.envase, 30),
    habitual: p?.habitual === true,
  }));
  const claves = new Set<string>();
  for (const f of filas) {
    await comprobarProveedor(db, f.proveedor_id);
    if (f.envase && f.lote === 1) fail(400, `Di cuántas unidades trae cada ${f.envase.toLowerCase()}, en el lote`);
    const clave = `${f.proveedor_id}|${f.marca.toLowerCase()}|${f.referencia_fabricante.toLowerCase()}`;
    if (claves.has(clave)) fail(400, 'Hay dos líneas con el mismo proveedor, la misma marca y la misma referencia');
    claves.add(clave);
  }
  if (filas.filter((f) => f.habitual).length > 1) fail(400, 'Solo puede haber un proveedor habitual');
  if (filas.length && !filas.some((f) => f.habitual)) filas[0]!.habitual = true;
  const habitual = filas.find((f) => f.habitual) ?? null;
  const hoy = diaEn(await zonaDe(db, orgDe(c.get('user'))), nowStamp());
  const desde = optionalDate(b.precios_desde, 'Desde cuándo valen') ?? hoy;
  if (desde > hoy) fail(400, 'Los precios no pueden valer desde un día que no ha llegado');
  if (desde < hoy) {
    const ultimo = await db
      .prepare('SELECT max(desde) AS dia FROM precios_de_compra WHERE repuesto_id = ?')
      .bind(id)
      .first<{ dia: string | null }>();
    if (ultimo?.dia && ultimo.dia > desde) fail(409, 'Ya hay precios apuntados después de ese día');
  }
  const origen = optionalText(b.precios_origen, 120);
  await db.batch([
    db.prepare('DELETE FROM repuesto_proveedores WHERE repuesto_id = ?').bind(id),
    ...filas.map((f) =>
      db
        .prepare(
          `INSERT INTO repuesto_proveedores (repuesto_id, proveedor_id, marca, referencia_fabricante,
             referencia_proveedor, precio, plazo_dias, lote, envase, habitual) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id,
          f.proveedor_id,
          f.marca,
          f.referencia_fabricante,
          f.referencia_proveedor,
          f.precio,
          f.plazo_dias === null ? null : Math.round(f.plazo_dias),
          f.lote,
          f.envase,
          f.habitual ? 1 : 0,
        ),
    ),
    db
      .prepare('UPDATE repuestos SET proveedor_id = ?, referencia_proveedor = ? WHERE id = ?')
      .bind(habitual?.proveedor_id ?? null, habitual?.referencia_proveedor ?? '', id),
    sentenciaPrecios(db, [id], { desde, origen, usuario: c.get('user').id }),
  ]);
  return reply<'putAlmacenRepuestosByIdProveedores'>(c, { ok: true });
});

/**
 * La lista de compra: lo que hay que pedir y no está ya en camino. Para cada repuesto, a quién se le puede comprar,
 * cuántos días dura lo que queda (al consumo de los últimos doce meses) y los equivalentes que tienen algo disponible.
 */
almacen.get('/compra', async (c) => {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const { results } = await db
    .prepare(`SELECT ${columnasRepuesto(org)} ${DESDE_REPUESTO} WHERE r.activo = 1 ORDER BY r.codigo`)
    .all<FilaBase>();
  const aPedir = results.map(completar).filter((r) => r.a_pedir && !r.en_camino && !r.en_revision);
  const ids = aPedir.map((r) => r.id);
  const [opciones, equivalentes, salidas] = await Promise.all([
    opcionesDe(db, org, ids),
    equivalentesDe(db, org, ids),
    ids.length
      ? db
          .prepare(
            `SELECT m.repuesto_id, SUM(-m.cantidad) AS salidas FROM movimientos m
             JOIN almacenes al ON al.id = m.almacen_id
             WHERE al.organizacion_id = ? AND m.tipo IN ('salida', 'devolucion')
               AND m.creado >= datetime('now', '-365 days') AND m.repuesto_id IN (${ids.map(() => '?').join(', ')})
             GROUP BY m.repuesto_id`,
          )
          .bind(org, ...ids)
          .all<{ repuesto_id: number; salidas: number }>()
      : Promise.resolve({ results: [] as { repuesto_id: number; salidas: number }[] }),
  ]);
  const consumo = new Map(salidas.results.map((s) => [s.repuesto_id, consumoDiario(s.salidas)]));
  const lineas = aPedir.map((r) => {
    const disponible = Math.round((r.existencias - r.reservado) * 1000) / 1000;
    return {
      repuesto_id: r.id,
      codigo: r.codigo,
      descripcion: r.descripcion,
      unidad: r.unidad,
      familia_nombre: r.familia_nombre,
      critico: r.critico,
      nivel: r.nivel,
      existencias: r.existencias,
      disponible,
      punto_efectivo: r.punto_efectivo,
      cantidad_sugerida: r.cantidad_sugerida,
      precio_medio: r.precio,
      dias_cobertura: diasDeCobertura(disponible, consumo.get(r.id) ?? 0),
      opciones: opciones.get(r.id) ?? [],
      equivalentes: (equivalentes.get(r.id) ?? []).filter((e) => e.disponible > 0),
    };
  });
  const provIds = [...new Set(lineas.flatMap((l) => l.opciones.map((o) => o.proveedor_id)))];
  const proveedores = provIds.length
    ? (
        await db
          .prepare(
            `SELECT p.id, p.nombre, p.plazo_entrega_dias, p.pedido_minimo,
               (SELECT x.id FROM pedidos x WHERE x.proveedor_id = p.id AND x.organizacion_id = ?
                  AND x.estado = 'borrador' ORDER BY x.id DESC LIMIT 1) AS borrador_id
             FROM proveedores p WHERE p.id IN (${provIds.map(() => '?').join(', ')}) ORDER BY p.nombre`,
          )
          .bind(org, ...provIds)
          .all<Omit<OpResponse<'getAlmacenCompra'>['proveedores'][number], 'a_tiempo_pct'>>()
      ).results
    : [];
  const aTiempo = await aTiempoPorProveedor(db, org, provIds);
  return reply<'getAlmacenCompra'>(c, {
    lineas,
    proveedores: proveedores.map((p) => ({ ...p, a_tiempo_pct: aTiempo.get(p.id) ?? null })),
  });
});

/**
 * Prepara los pedidos de lo marcado en la lista de compra: uno por proveedor, en borrador, para revisarlo antes de
 * enviarlo. Si ya hay un borrador con ese proveedor, se añade a él (sumando la cantidad si el repuesto ya estaba). La
 * cantidad se redondea al lote de esa opción. Sin precio, el pactado de la opción o, si no, el precio medio.
 */
almacen.post('/compra', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postAlmacenCompra'>(c);
  if (!Array.isArray(b.lineas) || !b.lineas.length) fail(400, 'No has marcado nada que pedir');
  const lineas = b.lineas.map((l) => ({
    repuesto_id: optionalId(l?.repuesto_id, 'Repuesto') ?? fail(400, 'Falta el repuesto de una línea'),
    proveedor_id: optionalId(l?.proveedor_id, 'Proveedor') ?? fail(400, 'Falta el proveedor de una línea'),
    cantidad: optionalNumber(l?.cantidad, 'Cantidad', 0.001, 1_000_000) ?? fail(400, 'Falta la cantidad de una línea'),
    precio: optionalNumber(l?.precio, 'Precio', 0, 1_000_000),
  }));
  const porProveedor = new Map<number, typeof lineas>();
  for (const l of lineas) porProveedor.set(l.proveedor_id, [...(porProveedor.get(l.proveedor_id) ?? []), l]);
  const fuera: OpResponse<'postAlmacenCompra'>['pedidos'] = [];
  for (const [proveedorId, deEste] of porProveedor) {
    await comprobarProveedor(db, proveedorId);
    const proveedor = (await db
      .prepare('SELECT nombre FROM proveedores WHERE id = ?')
      .bind(proveedorId)
      .first<{ nombre: string }>())!;
    const stmts: D1PreparedStatement[] = [];
    let pedidoId = (
      await db
        .prepare(
          `SELECT id FROM pedidos WHERE proveedor_id = ? AND organizacion_id = ? AND estado = 'borrador'
           ORDER BY id DESC LIMIT 1`,
        )
        .bind(proveedorId, org)
        .first<{ id: number }>()
    )?.id;
    const nuevo = pedidoId === undefined;
    if (nuevo) {
      pedidoId = (await db
        .prepare(
          `INSERT INTO pedidos (proveedor_id, notas, creado_por, organizacion_id)
           VALUES (?, 'Preparado desde la lista de compra', ?, ?) RETURNING id`,
        )
        .bind(proveedorId, u.id, org)
        .first<{ id: number }>())!.id;
    }
    for (const l of deEste) {
      const r =
        (await db
          .prepare(
            `SELECT r.precio, rp.precio AS pactado, rp.lote FROM repuestos r
             LEFT JOIN repuesto_proveedores rp ON rp.repuesto_id = r.id AND rp.proveedor_id = ?
             WHERE r.id = ? ORDER BY rp.habitual DESC LIMIT 1`,
          )
          .bind(proveedorId, l.repuesto_id)
          .first<{ precio: number; pactado: number | null; lote: number | null }>()) ??
        fail(400, 'Ese repuesto no existe');
      const cantidad = redondearALote(l.cantidad, r.lote ?? 1);
      const precio = l.precio ?? r.pactado ?? r.precio;
      const yaEsta = await db
        .prepare(
          'SELECT id FROM pedido_lineas WHERE pedido_id = ? AND repuesto_id = ? AND solicitud_linea_id IS NULL LIMIT 1',
        )
        .bind(pedidoId, l.repuesto_id)
        .first<{ id: number }>();
      stmts.push(
        yaEsta
          ? db
              .prepare('UPDATE pedido_lineas SET cantidad = round(cantidad + ?, 4), precio = ? WHERE id = ?')
              .bind(cantidad, precio, yaEsta.id)
          : db
              .prepare('INSERT INTO pedido_lineas (pedido_id, repuesto_id, cantidad, precio) VALUES (?, ?, ?, ?)')
              .bind(pedidoId, l.repuesto_id, cantidad, precio),
      );
    }
    await db.batch(stmts);
    fuera.push({ id: pedidoId!, proveedor_id: proveedorId, proveedor: proveedor.nombre, nuevo, lineas: deEste.length });
  }
  return reply<'postAlmacenCompra'>(c, { pedidos: fuera }, 201);
});
