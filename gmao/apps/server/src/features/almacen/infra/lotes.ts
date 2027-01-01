import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requireCatalogoComun, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { oneOf, optionalDate, optionalId, optionalText, param } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { type Control, CONTROLES, type EntradaLote, motivoNoUsar } from '../domain/lotes.ts';
import type { EstadoRepuesto } from './stock.ts';

/** Lotes y números de serie de los repuestos: cuáles hay, dónde se han usado y cuáles no se pueden usar. */
export const lotes = new Hono<AppEnv>();

const hoy = () => new Date().toISOString().slice(0, 10);

/**
 * Los lotes que entran tienen que cuadrar con los que ya se conocen: la misma caducidad y, con número de serie, que esa
 * pieza no esté ya en el almacén.
 */
export async function comprobarLotes(
  db: D1Database,
  org: number,
  entradas: { repuesto_id: number; control: Control; lotes: EntradaLote[] }[],
): Promise<void> {
  const todos = entradas.flatMap((e) =>
    e.lotes.map((l) => ({ r: e.repuesto_id, c: l.codigo, k: l.caduca, s: e.control === 'serie' ? 1 : 0 })),
  );
  if (!todos.length) return;
  const { results } = await db
    .prepare(
      `SELECT x.codigo, x.caduca, x.retirado, j.value ->> 'k' AS nueva, j.value ->> 's' AS serie,
         (SELECT COALESCE(SUM(cantidad), 0) FROM movimientos WHERE lote_id = x.id) AS hay
       FROM json_each(?) j JOIN lotes x ON x.organizacion_id = ? AND x.repuesto_id = j.value ->> 'r'
         AND x.codigo = j.value ->> 'c'`,
    )
    .bind(JSON.stringify(todos), org)
    .all<{
      codigo: string;
      caduca: string | null;
      retirado: string;
      nueva: string | null;
      serie: number;
      hay: number;
    }>();
  for (const x of results) {
    if (x.serie && x.hay > 0) fail(409, `La pieza ${x.codigo} ya está en el almacén`);
    if (x.retirado) fail(409, `${x.codigo} está retirado: ${x.retirado}`);
    if (x.nueva && x.caduca && x.nueva !== x.caduca)
      fail(409, `${x.codigo} ya consta con otra caducidad (${x.caduca}). Cámbiala en su ficha si estaba mal`);
  }
}

/** De qué lote sale algo de un almacén, o null si sale de lo que no tiene lote. `usar`: va a una máquina. */
export async function loteQueSale(
  db: D1Database,
  org: number,
  r: EstadoRepuesto,
  almacen: number,
  v: unknown,
  cantidad: number,
  usar: boolean,
): Promise<number | null> {
  const id = optionalId(v, 'Lote');
  const palabra = r.control === 'serie' ? 'número de serie' : 'lote';
  if (id === null) {
    const sueltas = Math.round((r.enAlmacen - r.enLotes) * 10_000) / 10_000;
    if (r.control !== 'no' && cantidad > sueltas)
      fail(400, sueltas > 0 ? `Sin ${palabra} solo hay ${sueltas}: elige el ${palabra}` : `Elige el ${palabra}`);
    return null;
  }
  const l =
    (await db
      .prepare(
        `SELECT x.codigo, x.caduca, x.retirado, (SELECT COALESCE(round(SUM(cantidad), 4), 0) FROM movimientos
           WHERE lote_id = x.id AND almacen_id = ?) AS hay
         FROM lotes x WHERE x.id = ? AND x.repuesto_id = ? AND x.organizacion_id = ?`,
      )
      .bind(almacen, id, r.id, org)
      .first<{ codigo: string; caduca: string | null; retirado: string; hay: number }>()) ??
    fail(400, `Ese ${palabra} no existe`);
  if (l.hay < cantidad) fail(409, `De ${l.codigo} quedan ${l.hay} en ese almacén`);
  const pega = usar ? motivoNoUsar(l, hoy()) : null;
  if (pega) fail(409, `${l.codigo} no se puede usar, ${pega}`);
  return id;
}

/**
 * Lo que antes caduca sale antes (FEFO). Si se coge otro habiendo en ese almacén uno que se puede usar y caduca antes,
 * hay que decir por qué. Devuelve lo que se apunta en el movimiento, vacío si no hacía falta.
 */
export async function porQueEseLote(
  db: D1Database,
  lote: number | null,
  almacen: number,
  motivo: unknown,
): Promise<string> {
  if (lote === null) return '';
  const antes = await db
    .prepare(
      `SELECT x.codigo, x.caduca FROM lotes e JOIN lotes x ON x.repuesto_id = e.repuesto_id
         AND x.organizacion_id = e.organizacion_id
       WHERE e.id = ?1 AND x.id <> e.id AND x.retirado = '' AND x.caduca >= ?3
         AND (e.caduca IS NULL OR x.caduca < e.caduca)
         AND (SELECT COALESCE(SUM(m.cantidad), 0) FROM movimientos m
           WHERE m.lote_id = x.id AND m.almacen_id = ?2) > 0.0001
       ORDER BY x.caduca, x.id LIMIT 1`,
    )
    .bind(lote, almacen, hoy())
    .first<{ codigo: string; caduca: string }>();
  if (!antes) return '';
  const dicho = optionalText(motivo, 200);
  if (!dicho) fail(409, `${antes.codigo} caduca antes (${antes.caduca}): usa ese o di por qué no`);
  return `Se deja ${antes.codigo}, que caduca antes: ${dicho}`;
}

/** Lo que queda de un lote en un almacén. */
export const quedaDeLote = async (db: D1Database, lote: number, almacen: number): Promise<number> =>
  (await db
    .prepare('SELECT COALESCE(SUM(cantidad), 0) AS n FROM movimientos WHERE lote_id = ? AND almacen_id = ?')
    .bind(lote, almacen)
    .first<{ n: number }>())!.n;

/** De ningún lote puede salir más de lo que hay, ni haber en lotes más que en el almacén. Va detrás del movimiento. */
export const lotesCuadran = (db: D1Database, repuesto: number, almacen: number): D1PreparedStatement =>
  exigir(
    db,
    `NOT EXISTS (SELECT 1 FROM movimientos WHERE repuesto_id = ?1 AND almacen_id = ?2 AND lote_id IS NOT NULL
       GROUP BY lote_id HAVING SUM(cantidad) < -0.0001)
     AND (SELECT COALESCE(SUM(cantidad), 0) FROM movimientos
       WHERE repuesto_id = ?1 AND almacen_id = ?2 AND lote_id IS NOT NULL)
       <= COALESCE((SELECT cantidad FROM existencias WHERE repuesto_id = ?1 AND almacen_id = ?2), 0) + 0.0001`,
    repuesto,
    almacen,
  );

type R = OpResponse<'getAlmacenRepuestosByIdLotes'>;

/** Los lotes de un repuesto: los que quedan, delante; el que antes caduca, el primero. Y en qué órdenes se han usado. */
lotes.get('/repuestos/:id/lotes', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const id = param(c);
  const r =
    (await db.prepare('SELECT control FROM repuestos WHERE id = ?').bind(id).first<{ control: Control }>()) ??
    fail(404, 'Ese repuesto no existe');
  const [filas, donde, usos, sueltas] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT x.id, x.codigo, x.caduca, x.certificado, x.retirado,
           (SELECT COALESCE(round(SUM(cantidad), 4), 0) FROM movimientos WHERE lote_id = x.id) AS hay
         FROM lotes x WHERE x.repuesto_id = ? AND x.organizacion_id = ?
         ORDER BY hay <= 0, x.caduca IS NULL, x.caduca, x.id LIMIT 500`,
      )
      .bind(id, org),
    db
      .prepare(
        `SELECT m.lote_id, m.almacen_id, a.nombre AS almacen, round(SUM(m.cantidad), 4) AS cantidad
         FROM movimientos m JOIN almacenes a ON a.id = m.almacen_id
         WHERE m.repuesto_id = ? AND a.organizacion_id = ? AND m.lote_id IS NOT NULL
         GROUP BY m.lote_id, m.almacen_id HAVING round(SUM(m.cantidad), 4) > 0 ORDER BY a.nombre`,
      )
      .bind(id, org),
    db
      .prepare(
        `SELECT m.lote_id, m.orden_id, a.id AS activo_id, a.codigo AS maquina, round(SUM(-m.cantidad), 4) AS cantidad
         FROM movimientos m JOIN ordenes o ON o.id = m.orden_id JOIN activos a ON a.id = o.activo_id
         WHERE m.repuesto_id = ? AND m.lote_id IS NOT NULL AND ${filtroActivos(u)}
         GROUP BY m.lote_id, m.orden_id HAVING round(SUM(-m.cantidad), 4) > 0 ORDER BY m.orden_id DESC`,
      )
      .bind(id),
    db
      .prepare(
        `SELECT e.almacen_id, a.nombre AS almacen, round(e.cantidad - COALESCE((SELECT SUM(m.cantidad)
           FROM movimientos m WHERE m.repuesto_id = e.repuesto_id AND m.almacen_id = e.almacen_id
             AND m.lote_id IS NOT NULL), 0), 4) AS cantidad
         FROM existencias e JOIN almacenes a ON a.id = e.almacen_id
         WHERE e.repuesto_id = ? AND a.organizacion_id = ? ORDER BY a.nombre`,
      )
      .bind(id, org),
  ]);
  const de = <T>(l: { results: unknown[] } | undefined, lote: number) =>
    ((l?.results ?? []) as (T & { lote_id?: number })[])
      .filter((x) => x.lote_id === lote)
      .map((x): T => {
        const y = { ...x };
        delete y.lote_id;
        return y;
      });
  type L = R['lotes'][number];
  return reply<'getAlmacenRepuestosByIdLotes'>(c, {
    control: r.control,
    lotes: (filas!.results as unknown as Omit<L, 'por_almacen' | 'ordenes' | 'no_usar'>[]).map((x) => ({
      ...x,
      no_usar: motivoNoUsar(x, hoy()),
      por_almacen: de<L['por_almacen'][number]>(donde, x.id),
      ordenes: de<L['ordenes'][number]>(usos, x.id),
    })),
    sueltas: (sueltas!.results as unknown as R['sueltas']).filter((x) => x.cantidad > 0),
  });
});

/** Si hay que saber el lote o la serie. Es del catálogo, común a toda la instalación. */
lotes.put('/repuestos/:id/control', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  requireCatalogoComun(c);
  const db = c.env.DB;
  const id = param(c);
  const b = await readOpBody<'putAlmacenRepuestosByIdControl'>(c);
  const control = oneOf(b.control, CONTROLES, 'Cómo se lleva');
  if (!(await db.prepare('SELECT 1 FROM repuestos WHERE id = ?').bind(id).first())) fail(404, 'Ese repuesto no existe');
  const libre = `(NOT EXISTS (SELECT 1 FROM lotes WHERE repuesto_id = ?1)
    OR (SELECT control FROM repuestos WHERE id = ?1) = ?2)`;
  if (!(await db.prepare(`SELECT 1 WHERE ${libre}`).bind(id, control).first()))
    fail(409, 'Ya hay lotes o números de serie apuntados de este repuesto: no se puede cambiar');
  await db.batch([
    exigir(db, libre, id, control),
    db.prepare('UPDATE repuestos SET control = ? WHERE id = ?').bind(control, id),
  ]);
  return reply<'putAlmacenRepuestosByIdControl'>(c, { ok: true });
});

/** Corregir la caducidad o el certificado, y retirar un lote que no se debe usar o volver a permitirlo. */
lotes.put('/lotes/:id', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const b = await readOpBody<'putAlmacenLotesById'>(c);
  const x =
    (await db
      .prepare('SELECT id, codigo, caduca, retirado FROM lotes WHERE id = ? AND organizacion_id = ?')
      .bind(param(c), org)
      .first<{ id: number; codigo: string; caduca: string | null; retirado: string }>()) ??
    fail(404, 'Ese lote no existe');
  const caduca = optionalDate(b.caduca, 'Caducidad');
  const retirado = optionalText(b.retirado, 300);
  const cambios = [
    caduca !== x.caduca ? `caduca ${x.caduca ?? 'sin fecha'} → ${caduca ?? 'sin fecha'}` : '',
    retirado !== x.retirado ? (retirado ? `retirado: ${retirado}` : 'se puede volver a usar') : '',
  ].filter(Boolean);
  await db.batch([
    db
      .prepare('UPDATE lotes SET caduca = ?, certificado = ?, retirado = ? WHERE id = ?')
      .bind(caduca, optionalText(b.certificado, 120), retirado, x.id),
    ...(cambios.length
      ? [
          auditar(c, {
            ...{ organizacion_id: org, accion: 'lote.cambio', objeto: `lote:${x.id}` },
            detalle: `${x.codigo}: ${cambios.join('; ')}`,
          }),
        ]
      : []),
  ]);
  return reply<'putAlmacenLotesById'>(c, { ok: true });
});
