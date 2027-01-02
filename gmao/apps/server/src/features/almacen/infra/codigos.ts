import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requireCatalogoComun, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { oneOf, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import { sinJuntar } from './stock.ts';

/**
 * Los otros códigos de cada repuesto, lo que hay detrás de un código leído y lo que hay en cada hueco del almacén
 * (ADR 0208). Se monta en /api/almacen.
 */
export const codigos = new Hono<AppEnv>();

const TIPOS = ['barras', 'proveedor', 'antiguo', 'radio', 'otro'] as const;
/** Como se compara un código: en mayúsculas y sin espacios. */
export const normalCodigo = (x: string): string => x.toUpperCase().replace(/\s+/g, '');
const NORMAL = (columna: string) => `upper(replace(${columna}, ' ', ''))`;

type Leido = OpResponse<'getAlmacenLeer'>;

/** Un código que ya tuvo un repuesto no se le da a otro. */
export async function comprobarCodigoUsado(db: D1Database, codigo: string, id = 0): Promise<void> {
  const r = await db
    .prepare(
      `SELECT r.codigo FROM repuesto_codigos x JOIN repuestos r ON r.id = x.repuesto_id
       WHERE x.normal = ? AND x.repuesto_id <> ?`,
    )
    .bind(normalCodigo(codigo), id)
    .first<{ codigo: string }>();
  if (r) fail(409, `${codigo} es otro código de ${r.codigo}: usa uno distinto`);
}

/** Al cambiar el código de un repuesto, el de antes se guarda para que siga encontrándose. */
export const guardarCodigoAnterior = (db: D1Database, id: number, antes: string, usuario: number) =>
  db
    .prepare(
      `INSERT INTO repuesto_codigos (repuesto_id, codigo, normal, tipo, usuario_id) VALUES (?, ?, ?, 'antiguo', ?)
       ON CONFLICT (normal) DO NOTHING`,
    )
    .bind(id, antes, normalCodigo(antes), usuario);

codigos.get('/repuestos/:id/codigos', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT x.codigo, x.tipo, x.nota, x.creado, u.nombre AS usuario FROM repuesto_codigos x
       LEFT JOIN usuarios u ON u.id = x.usuario_id WHERE x.repuesto_id = ? ORDER BY x.tipo, x.codigo`,
  )
    .bind(param(c))
    .all<OpResponse<'getAlmacenRepuestosByIdCodigos'>[number]>();
  return reply<'getAlmacenRepuestosByIdCodigos'>(c, results);
});

/** La lista entera. Los que siguen conservan quién los apuntó y cuándo. */
codigos.put('/repuestos/:id/codigos', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  requireCatalogoComun(c);
  const db = c.env.DB;
  const id = param(c);
  const r =
    (await db.prepare('SELECT codigo FROM repuestos WHERE id = ?').bind(id).first<{ codigo: string }>()) ??
    fail(404, 'Ese repuesto no existe');
  await sinJuntar(db, id);
  const b = await readOpBody<'putAlmacenRepuestosByIdCodigos'>(c);
  if (!Array.isArray(b.codigos)) fail(400, 'Falta la lista de códigos');
  if (b.codigos.length > 50) fail(400, 'Son demasiados: 50 como mucho');
  const filas = b.codigos.map((x) => {
    const codigo = text(x?.codigo, 'el código', 80);
    return {
      ...{ codigo, normal: normalCodigo(codigo), tipo: oneOf(x?.tipo, TIPOS, 'Qué código es') },
      nota: optionalText(x?.nota, 120),
    };
  });
  const vistos = new Set<string>();
  for (const f of filas) {
    if (vistos.has(f.normal)) fail(400, `${f.codigo} está dos veces`);
    vistos.add(f.normal);
  }
  const lista = JSON.stringify(filas);
  const ajeno = await db
    .prepare(
      `SELECT j.value ->> 'codigo' AS codigo, r.codigo AS de FROM json_each(?1) j
         JOIN repuestos r ON r.id <> ?2 AND ${NORMAL('r.codigo')} = j.value ->> 'normal'
       UNION ALL
       SELECT j.value ->> 'codigo', r.codigo FROM json_each(?1) j
         JOIN repuesto_codigos x ON x.normal = j.value ->> 'normal' AND x.repuesto_id <> ?2
         JOIN repuestos r ON r.id = x.repuesto_id LIMIT 1`,
    )
    .bind(lista, id)
    .first<{ codigo: string; de: string }>();
  if (ajeno) fail(409, `${ajeno.codigo} ya es de ${ajeno.de}`);
  await db.batch([
    db
      .prepare(
        `DELETE FROM repuesto_codigos WHERE repuesto_id = ?
           AND normal NOT IN (SELECT value ->> 'normal' FROM json_each(?))`,
      )
      .bind(id, lista),
    db
      .prepare(
        `INSERT INTO repuesto_codigos (repuesto_id, codigo, normal, tipo, nota, usuario_id)
         SELECT ?1, value ->> 'codigo', value ->> 'normal', value ->> 'tipo', value ->> 'nota', ?3 FROM json_each(?2)
         WHERE true ON CONFLICT (normal) DO UPDATE SET codigo = excluded.codigo, tipo = excluded.tipo, nota = excluded.nota`,
      )
      .bind(id, lista, c.get('user').id),
    auditar(c, {
      ...{ accion: 'repuesto.codigos', modulo: 'almacen', objeto: `repuesto:${id}` },
      detalle: `${r.codigo}: ${filas.map((f) => f.codigo).join(', ') || 'ninguno'}`.slice(0, 300),
    }),
  ]);
  return reply<'putAlmacenRepuestosByIdCodigos'>(c, { ok: true });
});

/**
 * De quién es un código leído con el lector o escrito: el del repuesto, otro de los suyos, una referencia, un lote o
 * serie, un hueco o una máquina. Si es de varios salen todos y elige la persona. Uno juntado lleva al que se quedó.
 */
codigos.get('/leer', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const codigo = text(c.req.query('codigo'), 'el código', 120);
  const n = normalCodigo(codigo);
  const [repuestos, huecos, maquinas] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `WITH dio AS (
           SELECT id, 'codigo' AS por, 0 AS orden FROM repuestos WHERE ${NORMAL('codigo')} = ?1
           UNION ALL SELECT repuesto_id, tipo, 1 FROM repuesto_codigos WHERE normal = ?1
           UNION ALL SELECT id, 'referencia', 2 FROM repuestos
             WHERE ?1 IN (${NORMAL('referencia_fabricante')}, ${NORMAL('referencia_proveedor')})
           UNION ALL SELECT repuesto_id, 'referencia', 2 FROM repuesto_proveedores
             WHERE ?1 IN (${NORMAL('referencia_fabricante')}, ${NORMAL('referencia_proveedor')})
           UNION ALL SELECT repuesto_id, 'lote', 3 FROM lotes WHERE organizacion_id = ?2 AND ${NORMAL('codigo')} = ?1),
         final AS (SELECT COALESCE(f.queda_id, d.id) AS id, d.por, d.orden FROM dio d
           LEFT JOIN repuesto_fusiones f ON f.quita_id = d.id)
         SELECT r.id, r.codigo, r.descripcion, r.activo, x.por, min(x.orden) AS orden
         FROM final x JOIN repuestos r ON r.id = x.id GROUP BY r.id ORDER BY orden, r.activo DESC, r.codigo LIMIT 30`,
      )
      .bind(n, org),
    db
      .prepare(
        `SELECT al.id AS almacen_id, al.nombre AS almacen, min(e.hueco) AS hueco FROM existencias e
           JOIN almacenes al ON al.id = e.almacen_id
         WHERE al.organizacion_id = ?2 AND e.hueco <> '' AND ${NORMAL('e.hueco')} = ?1 GROUP BY al.id ORDER BY al.codigo`,
      )
      .bind(n, org),
    db
      .prepare(
        `SELECT a.id, a.codigo, a.nombre FROM activos a WHERE ${NORMAL('a.codigo')} = ? AND ${filtroActivos(u)} LIMIT 5`,
      )
      .bind(n),
  ]);
  return reply<'getAlmacenLeer'>(c, {
    repuestos: (repuestos!.results as (Omit<Leido['repuestos'][number], 'activo'> & { activo: number })[]).map((r) => ({
      ...{ id: r.id, codigo: r.codigo, descripcion: r.descripcion, por: r.por, activo: Boolean(r.activo) },
    })),
    huecos: huecos!.results as unknown as Leido['huecos'],
    maquinas: maquinas!.results as unknown as Leido['maquinas'],
  });
});

/** Los huecos en uso de cada almacén. */
codigos.get('/huecos', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT al.id AS almacen_id, al.nombre AS almacen, e.hueco, COUNT(*) AS repuestos FROM existencias e
       JOIN almacenes al ON al.id = e.almacen_id JOIN repuestos r ON r.id = e.repuesto_id
     WHERE al.organizacion_id = ? AND al.activo = 1 AND e.hueco <> '' AND (r.activo = 1 OR e.cantidad <> 0)
     GROUP BY al.id, e.hueco ORDER BY al.codigo, e.hueco`,
  )
    .bind(orgDe(c.get('user')))
    .all<OpResponse<'getAlmacenHuecos'>[number]>();
  return reply<'getAlmacenHuecos'>(c, results);
});

/** Lo que hay en un hueco. */
codigos.get('/huecos/contenido', async (c) => {
  const db = c.env.DB;
  const almacen = optionalId(c.req.query('almacen_id'), 'Almacén') ?? fail(400, 'Falta el almacén');
  const hueco = text(c.req.query('hueco'), 'el hueco', 40);
  const a =
    (await db
      .prepare('SELECT nombre FROM almacenes WHERE id = ? AND organizacion_id = ?')
      .bind(almacen, orgDe(c.get('user')))
      .first<{ nombre: string }>()) ?? fail(404, 'Ese almacén no existe');
  const { results } = await db
    .prepare(
      `SELECT r.id, r.codigo, r.descripcion, r.unidad, e.cantidad FROM existencias e JOIN repuestos r ON r.id = e.repuesto_id
       WHERE e.almacen_id = ? AND ${NORMAL('e.hueco')} = ? AND (r.activo = 1 OR e.cantidad <> 0) ORDER BY r.codigo`,
    )
    .bind(almacen, normalCodigo(hueco))
    .all<OpResponse<'getAlmacenHuecosContenido'>['repuestos'][number]>();
  return reply<'getAlmacenHuecosContenido'>(c, { almacen: a.nombre, hueco, repuestos: results });
});
