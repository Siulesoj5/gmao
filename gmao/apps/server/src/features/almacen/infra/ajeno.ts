import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { enPrueba, filtroActivos, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  isoDate,
  nowStamp,
  oneOf,
  optionalDate,
  optionalId,
  optionalNumber,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import type { Notificacion } from '../../notificaciones/infra/notificar.ts';
import { diaEn } from '../../plan/domain/semana.ts';
import { elegir, loQueDejan, sirven } from '../domain/ajeno.ts';
import { precioMedio } from '../domain/valoracion.ts';
import { avisoStockBajo } from './avisos.ts';
import { zonaDe } from './inventarios.ts';
import { loteQueSale } from './lotes.ts';
import { comprobarSitio, conMotivo } from './sitio.ts';
import { estadoRepuesto, sentenciasMovimiento } from './stock.ts';

/**
 * El material de otra empresa que se guarda aquí (ADR 0209). Lo de terceros solo se gasta con un permiso de su dueño; lo
 * que está en consigna se puede gastar siempre. Pasar algo de un dueño a otro es un paso aparte, con su precio y su
 * documento. Se monta en /api/almacen.
 */
export const ajeno = new Hono<AppEnv>();

type Salida = OpResponse<'getAlmacenAjeno'>;
type Permiso = Salida['permisos'][number];
const CAUSAS = ['compra', 'venta', 'cesion', 'fin_contrato', 'otra'] as const;
const hoyEn = async (db: D1Database, org: number) => diaEn(await zonaDe(db, org), nowStamp());
const USADO = (id: string) =>
  `max(0, round(COALESCE((SELECT -SUM(cantidad) FROM movimientos WHERE permiso_id = ${id}), 0), 4))`;

/** Los permisos de unos almacenes, con lo que ya se ha gastado de cada uno. */
const PERMISOS = `SELECT x.id, x.almacen_id, x.repuesto_id, r.codigo AS repuesto, x.activo_id, a.codigo AS maquina,
    x.cobertura_id, k.titulo AS contrato, x.cantidad, ${USADO('x.id')} AS usado, x.desde, x.hasta, x.documento,
    x.condiciones, u.nombre AS usuario, x.creado, x.retirado, x.motivo
  FROM permisos_material x LEFT JOIN repuestos r ON r.id = x.repuesto_id LEFT JOIN activos a ON a.id = x.activo_id
    LEFT JOIN coberturas k ON k.id = x.cobertura_id LEFT JOIN usuarios u ON u.id = x.usuario_id`;

/**
 * Con qué permiso sale algo del almacén, y lo que hay que comprobar al guardarlo. Si el almacén es propio o de consigna no
 * hace falta ninguno.
 */
export async function permisoDeUso(
  db: D1Database,
  org: number,
  x: { almacen: number; repuesto: number; cantidad: number; activo?: number | null },
): Promise<{ permiso_id: number | null; comprobar: D1PreparedStatement[] }> {
  const al = await db
    .prepare(
      `SELECT al.nombre, p.nombre AS dueno FROM almacenes al LEFT JOIN proveedores p ON p.id = al.propietario_id
       WHERE al.id = ? AND al.organizacion_id = ? AND al.tipo = 'terceros'`,
    )
    .bind(x.almacen, org)
    .first<{ nombre: string; dueno: string | null }>();
  if (!al) return { permiso_id: null, comprobar: [] };
  const { results } = await db
    .prepare(`${PERMISOS} WHERE x.almacen_id = ? AND x.retirado IS NULL`)
    .bind(x.almacen)
    .all<Permiso>();
  const [hoy, activo] = [await hoyEn(db, org), x.activo ?? null];
  const p = elegir(results, { ...x, activo, hoy });
  if (!p) {
    const hasta = loQueDejan(sirven(results, x.repuesto, activo, hoy)) ?? 0;
    fail(
      409,
      hasta > 0
        ? `Es de ${al.dueno ?? 'otra empresa'} y su permiso solo deja gastar ${hasta}`
        : `Es de ${al.dueno ?? 'otra empresa'} y no hay permiso para gastarlo. Lo apunta quien lleva el almacén, en «Material de otros»`,
    );
  }
  return {
    permiso_id: p.id,
    // Que dos salidas a la vez no pasen del tope.
    comprobar: [
      exigir(
        db,
        `(SELECT retirado IS NULL AND (cantidad IS NULL OR cantidad + 0.0001 >= ?2 + ${USADO('?1')})
          FROM permisos_material WHERE id = ?1)`,
        ...[p.id, x.cantidad],
      ),
    ],
  };
}

/** Lo que hay de otras empresas y hoy no se podría gastar en esa máquina: no se cuenta con ello para reservar. */
export async function ajenoSinPermiso(
  db: D1Database,
  org: number,
  x: { repuesto: number; activo: number | null },
): Promise<number> {
  const { results: hay } = await db
    .prepare(
      `SELECT al.id, e.cantidad FROM existencias e JOIN almacenes al ON al.id = e.almacen_id
       WHERE e.repuesto_id = ? AND al.organizacion_id = ? AND al.tipo = 'terceros' AND e.cantidad > 0`,
    )
    .bind(x.repuesto, org)
    .all<{ id: number; cantidad: number }>();
  if (!hay.length) return 0;
  const { results } = await db
    .prepare(`${PERMISOS} WHERE x.almacen_id IN (SELECT value FROM json_each(?)) AND x.retirado IS NULL`)
    .bind(JSON.stringify(hay.map((h) => h.id)))
    .all<Permiso>();
  const hoy = await hoyEn(db, org);
  return hay.reduce((suma, h) => {
    const valen = sirven(
      results.filter((p) => p.almacen_id === h.id),
      ...([x.repuesto, x.activo, hoy] as const),
    );
    return suma + Math.max(0, h.cantidad - (valen.length ? (loQueDejan(valen) ?? Infinity) : 0));
  }, 0);
}

ajeno.get('/ajeno', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const [almacenes, articulos, permisos, cambios] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT al.id, al.nombre, al.tipo, al.propietario_id, p.nombre AS propietario FROM almacenes al
           LEFT JOIN proveedores p ON p.id = al.propietario_id
         WHERE al.organizacion_id = ? AND al.tipo <> 'propio' AND al.activo = 1 ORDER BY p.nombre, al.codigo`,
      )
      .bind(org),
    db
      .prepare(
        `SELECT e.almacen_id, r.id, r.codigo, r.descripcion, r.unidad, r.control, e.cantidad FROM almacenes al
           JOIN existencias e ON e.almacen_id = al.id JOIN repuestos r ON r.id = e.repuesto_id
         WHERE al.organizacion_id = ? AND al.tipo <> 'propio' AND al.activo = 1 AND e.cantidad > 0 ORDER BY r.codigo`,
      )
      .bind(org),
    db
      .prepare(
        `${PERMISOS} JOIN almacenes al ON al.id = x.almacen_id
         WHERE al.organizacion_id = ? AND (x.activo_id IS NULL OR ${filtroActivos(u)})
         ORDER BY x.retirado IS NOT NULL, x.id DESC LIMIT 300`,
      )
      .bind(org),
    db
      .prepare(
        `SELECT x.id, r.codigo, x.repuesto_id, r.unidad, x.cantidad, x.precio, d.nombre AS de, n.nombre AS a, x.causa,
           x.documento, x.notas, u.nombre AS usuario, x.creado
         FROM cambios_de_dueno x JOIN repuestos r ON r.id = x.repuesto_id LEFT JOIN proveedores d ON d.id = x.de_dueno
           LEFT JOIN proveedores n ON n.id = x.a_dueno LEFT JOIN usuarios u ON u.id = x.usuario_id
         WHERE x.organizacion_id = ? ORDER BY x.id DESC LIMIT 100`,
      )
      .bind(org),
  ]);
  const hoy = await hoyEn(db, org);
  const todos = permisos!.results as unknown as Permiso[];
  type Articulo = Salida['almacenes'][number]['articulos'][number];
  return reply<'getAlmacenAjeno'>(c, {
    hoy,
    almacenes: (almacenes!.results as unknown as Omit<Salida['almacenes'][number], 'articulos'>[]).map((al) => ({
      ...al,
      articulos: (articulos!.results as unknown as (Omit<Articulo, 'permiso' | 'dejan'> & { almacen_id: number })[])
        .filter((x) => x.almacen_id === al.id)
        .map(({ almacen_id, ...x }) => {
          // Para verlo aquí cuentan también los que son para una máquina.
          const suyos = todos.filter((p) => p.almacen_id === almacen_id);
          const valen = [...new Set([null, ...suyos.map((p) => p.activo_id)])].flatMap((m) =>
            sirven(suyos, x.id, m, hoy),
          );
          const permiso = al.tipo === 'consigna' ? 'no_hace_falta' : valen.length ? 'hay' : 'falta';
          return { ...x, permiso, dejan: permiso === 'hay' ? loQueDejan(valen) : null };
        }),
    })),
    permisos: todos,
    cambios: cambios!.results as unknown as Salida['cambios'],
  });
});

ajeno.post('/ajeno/permisos', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postAlmacenAjenoPermisos'>(c);
  const almacen = optionalId(b.almacen_id, 'Almacén') ?? fail(400, 'Falta el almacén');
  const al =
    (await db
      .prepare(
        "SELECT nombre, propietario_id FROM almacenes WHERE id = ? AND organizacion_id = ? AND tipo = 'terceros'",
      )
      .bind(almacen, org)
      .first<{ nombre: string; propietario_id: number }>()) ?? fail(404, 'Ese almacén no guarda material de terceros');
  const f = {
    repuesto_id: optionalId(b.repuesto_id, 'Repuesto'),
    activo_id: optionalId(b.activo_id, 'Máquina'),
    cobertura_id: optionalId(b.cobertura_id, 'Contrato'),
    cantidad: optionalNumber(b.cantidad, 'Cuánto', 0.001, 1_000_000),
    desde: isoDate(b.desde) ?? fail(400, 'Falta desde cuándo vale'),
    hasta: optionalDate(b.hasta, 'Hasta cuándo'),
    documento: text(b.documento, 'dónde lo dicen', 200),
    condiciones: optionalText(b.condiciones, 500),
  };
  if (f.hasta && f.hasta < f.desde) fail(400, 'Acaba antes de empezar');
  if (f.cantidad !== null && f.repuesto_id === null) fail(400, 'Para poner un tope, di de qué repuesto');
  const hay = async (sql: string, ...x: unknown[]) =>
    Boolean(
      await db
        .prepare(sql)
        .bind(...x)
        .first(),
    );
  if (f.repuesto_id && !(await hay('SELECT 1 FROM repuestos WHERE id = ?', f.repuesto_id)))
    fail(400, 'Ese repuesto no existe');
  if (f.activo_id && !(await hay(`SELECT 1 FROM activos a WHERE a.id = ? AND ${filtroActivos(u)}`, f.activo_id)))
    fail(400, 'Esa máquina no existe');
  if (
    f.cobertura_id &&
    !(await hay(
      'SELECT 1 FROM coberturas WHERE id = ? AND organizacion_id = ? AND proveedor_id = ?',
      ...[f.cobertura_id, org, al.propietario_id],
    ))
  )
    fail(400, 'Ese contrato no es con el dueño del material');
  const r = await db.batch<{ id: number }>([
    db
      .prepare(
        `INSERT INTO permisos_material (almacen_id, ${Object.keys(f).join(', ')}, usuario_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(almacen, ...Object.values(f), u.id),
    auditar(c, {
      ...{ accion: 'almacen.permiso', modulo: 'almacen', objeto: `almacen:${almacen}`, motivo: f.documento },
      detalle: `${al.nombre}: ${f.cantidad === null ? 'sin tope' : f.cantidad}, del ${f.desde} ${f.hasta ? `al ${f.hasta}` : 'en adelante'}`,
    }),
  ]);
  return reply<'postAlmacenAjenoPermisos'>(c, { id: r[0]!.results[0]!.id }, 201);
});

/** Deja de valer. Lo que ya se gastó con él se queda como está. */
ajeno.post('/ajeno/permisos/:id/retirar', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const id = param(c);
  const p =
    (await db
      .prepare(
        `SELECT x.retirado, al.nombre, al.id AS almacen FROM permisos_material x JOIN almacenes al ON al.id = x.almacen_id
         WHERE x.id = ? AND al.organizacion_id = ?`,
      )
      .bind(id, orgDe(c.get('user')))
      .first<{ retirado: string | null; nombre: string; almacen: number }>()) ?? fail(404, 'Ese permiso no existe');
  const b = await readOpBody<'postAlmacenAjenoPermisosByIdRetirar'>(c);
  const motivo = text(b.motivo, 'por qué', 300);
  if (p.retirado) fail(409, 'Ya estaba retirado');
  await db.batch([
    db
      .prepare(
        'UPDATE permisos_material SET retirado = ?, retirado_por = ?, motivo = ? WHERE id = ? AND retirado IS NULL',
      )
      .bind(nowStamp(), c.get('user').id, motivo, id),
    auditar(c, {
      ...{ accion: 'almacen.permiso', modulo: 'almacen', objeto: `almacen:${p.almacen}`, motivo },
      detalle: `${p.nombre}: permiso retirado`,
    }),
  ]);
  return reply<'postAlmacenAjenoPermisosByIdRetirar'>(c, { ok: true });
});

/** Pasa de un dueño a otro: sale del almacén de uno y entra en el del otro. Si pasa a ser nuestro, cuenta en el precio medio. */
ajeno.post('/ajeno/cambios', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postAlmacenAjenoCambios'>(c);
  const [de, a] = [
    optionalId(b.de_id, 'De qué almacén') ?? fail(400, 'Falta de qué almacén sale'),
    optionalId(b.a_id, 'A qué almacén') ?? fail(400, 'Falta a qué almacén va'),
  ];
  const r = await estadoRepuesto(db, optionalId(b.repuesto_id, 'Repuesto') ?? fail(400, 'Falta el repuesto'), de, org);
  const { results } = await db
    .prepare(
      `SELECT al.id, al.nombre, al.activo, al.tipo, al.propietario_id, p.nombre AS dueno FROM almacenes al
         LEFT JOIN proveedores p ON p.id = al.propietario_id WHERE al.id IN (?, ?) AND al.organizacion_id = ?`,
    )
    .bind(de, a, org)
    .all<{
      id: number;
      nombre: string;
      activo: 0 | 1;
      tipo: string;
      propietario_id: number | null;
      dueno: string | null;
    }>();
  const origen = results.find((x) => x.id === de) ?? fail(400, 'Ese almacén no existe');
  const destino = results.find((x) => x.id === a) ?? fail(400, 'Ese almacén no existe');
  if (!destino.activo) fail(409, 'El almacén de destino está dado de baja');
  if (origen.propietario_id === destino.propietario_id)
    fail(409, 'Los dos almacenes son del mismo dueño: para moverlo, haz un traslado');
  const cantidad = optionalNumber(b.cantidad, 'Cantidad', 0.001, 1_000_000) ?? fail(400, 'Falta la cantidad');
  if (cantidad > r.enAlmacen) fail(409, `En ${origen.nombre} solo hay ${r.enAlmacen}`);
  const precio = optionalNumber(b.precio, 'Precio', 0, 1_000_000) ?? fail(400, 'Di a qué precio, o cero si no se paga');
  const causa = oneOf(b.causa, CAUSAS, 'Por qué cambia');
  const documento = text(b.documento, 'el documento en el que consta', 200);
  const lote_id = await loteQueSale(db, org, r, de, b.lote_id, cantidad, false);
  const porQue = await comprobarSitio(db, org, a, [{ repuesto_id: r.id, cantidad }], b.sitio_motivo);
  const notas = conMotivo(optionalText(b.notas, 300), porQue(r.id));
  const pata = (almacen_id: number, n: number, texto: string) =>
    sentenciasMovimiento(db, {
      ...{ repuesto_id: r.id, almacen_id, tipo: 'traslado', cantidad: n, precio, usuario_id: u.id, lote_id },
      comentario: `${texto}. ${documento}`,
    });
  // Lo protegido no se pasa a otra empresa: antes hay que dejar de protegerlo.
  if (destino.tipo === 'terceros') {
    const sobra = await db
      .prepare(
        `SELECT (SELECT COALESCE(SUM(e.cantidad), 0) FROM existencias e JOIN almacenes al ON al.id = e.almacen_id
           WHERE e.repuesto_id = x.repuesto_id AND al.organizacion_id = x.organizacion_id AND al.tipo <> 'terceros')
           - x.cantidad AS n
         FROM material_protegido x WHERE x.organizacion_id = ? AND x.repuesto_id = ? AND x.retirado IS NULL`,
      )
      .bind(org, r.id)
      .first<number>('n');
    if (sobra !== null && cantidad > sobra)
      fail(409, 'Parte está protegida: cambia antes lo protegido en «Material protegido»');
  }
  const propio = destino.tipo === 'propio';
  const nuestras = propio
    ? ((await db
        .prepare(
          `SELECT COALESCE(SUM(e.cantidad), 0) AS n FROM existencias e JOIN almacenes al ON al.id = e.almacen_id
           WHERE e.repuesto_id = ? AND al.tipo = 'propio'`,
        )
        .bind(r.id)
        .first<number>('n')) ?? 0)
    : 0;
  await db.batch([
    exigir(
      db,
      'COALESCE((SELECT cantidad FROM existencias WHERE repuesto_id = ? AND almacen_id = ?), 0) >= ?',
      ...[r.id, de, cantidad],
    ),
    ...pata(de, -cantidad, `Pasa a ser de ${destino.dueno ?? 'nosotros'}`),
    ...pata(a, cantidad, `Era de ${origen.dueno ?? 'nosotros'}`),
    db
      .prepare(
        `INSERT INTO cambios_de_dueno (organizacion_id, repuesto_id, lote_id, cantidad, de_almacen, a_almacen, de_dueno,
           a_dueno, precio, causa, documento, notas, usuario_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        ...[org, r.id, lote_id, cantidad, de, a, origen.propietario_id, destino.propietario_id],
        ...[precio, causa, documento, notas, u.id],
      ),
    // El precio medio es del catálogo común: en un entorno de prueba no se toca.
    ...(propio && !enPrueba(u)
      ? [
          db
            .prepare('UPDATE repuestos SET precio = ? WHERE id = ?')
            .bind(precioMedio(nuestras, r.precio, cantidad, precio), r.id),
        ]
      : []),
    auditar(c, {
      ...{ accion: 'almacen.dueno', modulo: 'almacen', objeto: `repuesto:${r.id}`, motivo: documento },
      detalle: `${cantidad} de ${origen.dueno ?? 'nosotros'} a ${destino.dueno ?? 'nosotros'}, a ${precio} €`,
    }),
  ]);
  await avisoStockBajo(db, r.id, org);
  return reply<'postAlmacenAjenoCambios'>(c, { ok: true }, 201);
});

const DIAS = 15;
/** Los permisos que se acaban en quince días y de los que queda material. */
export async function avisosDePermisos(db: D1Database, dia: string): Promise<Notificacion[]> {
  const { results } = await db
    .prepare(
      `SELECT x.id, x.hasta, al.nombre, al.organizacion_id AS org FROM permisos_material x
         JOIN almacenes al ON al.id = x.almacen_id
       WHERE x.retirado IS NULL AND x.hasta BETWEEN ?1 AND date(?1, '+${DIAS} days') AND al.tipo = 'terceros'
         AND EXISTS (SELECT 1 FROM existencias e WHERE e.almacen_id = al.id AND e.cantidad > 0
           AND (x.repuesto_id IS NULL OR e.repuesto_id = x.repuesto_id))`,
    )
    .bind(dia)
    .all<{ id: number; hasta: string; nombre: string; org: number }>();
  return results.map((x) => ({
    ...{ para: 'almacen.gestionar' as const, organizacion: x.org, tipo: 'material' as const },
    texto: `El permiso para gastar lo de ${x.nombre} se acaba el ${x.hasta.split('-').reverse().join('/')}`,
    ...{ enlace: '/almacen/ajeno', clave: `permiso_material:${x.id}:${x.hasta}` },
  }));
}
