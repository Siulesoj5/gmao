import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { enPrueba, filtroActivos, orgDe, requireCatalogoComun, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalDate, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { enOrganizacion, reservado, sinJuntar } from './stock.ts';

/**
 * Los repuestos que sirven en lugar de otros (ADR 0190). Quien lleva el almacén los propone, con su sentido, sus
 * condiciones y sus máquinas; quien lleva las tablas comunes los da por buenos. Solo se ofrecen los que valen hoy. Se
 * monta en /api/almacen.
 */
export const equivalentes = new Hono<AppEnv>();

type Ficha = OpResponse<'getAlmacenRepuestosByIdEquivalentes'>['equivalentes'][number];
type Equivalente = OpResponse<'getAlmacenCompra'>['lineas'][number]['equivalentes'][number];
const hoy = () => nowStamp().slice(0, 10);

/** Las parejas vistas desde los dos lados: `otro` puede ponerse en lugar de `de` si `sirve`. */
const LADOS = `(SELECT repuesto_a AS de, repuesto_b AS otro, sentido <> 'a_por_b' AS sirve, sentido <> 'b_por_a' AS al_reves, q.*
    FROM repuesto_equivalentes q WHERE repuesto_a IN (SELECT value FROM json_each(?1))
  UNION ALL SELECT repuesto_b, repuesto_a, sentido <> 'b_por_a', sentido <> 'a_por_b', q.*
    FROM repuesto_equivalentes q WHERE repuesto_b IN (SELECT value FROM json_each(?1)))`;
const COLUMNAS = (org: string) => `r.id, r.codigo, r.descripcion, r.fabricante, r.referencia_fabricante, r.unidad,
  round(${enOrganizacion('r.id', org)} - ${reservado('r.id', org)}, 3) AS disponible,
  COALESCE((SELECT e.hueco FROM existencias e JOIN almacenes al ON al.id = e.almacen_id
    WHERE e.repuesto_id = r.id AND al.organizacion_id = ${org} AND e.hueco <> ''
    ORDER BY e.cantidad DESC LIMIT 1), '') AS hueco`;
const MAQUINAS = `repuesto_equivalente_maquinas m WHERE m.repuesto_a = x.repuesto_a AND m.repuesto_b = x.repuesto_b`;
const VALE = `x.estado = 'valida' AND (x.hasta IS NULL OR x.hasta >= ?3) AND r.activo = 1`;

/**
 * Los que valen hoy en lugar de unos repuestos, con lo disponible en la organización. Con `activo`, solo los que valen
 * en esa máquina; sin él, se dice en cuáles.
 */
export async function equivalentesDe(
  db: D1Database,
  org: number,
  repuestos: readonly number[],
  activo: number | null = null,
): Promise<Map<number, Equivalente[]>> {
  const fuera = new Map<number, Equivalente[]>();
  if (!repuestos.length) return fuera;
  const { results } = await db
    .prepare(
      `SELECT x.de, ${COLUMNAS('?2')}, x.condiciones,
         COALESCE((SELECT group_concat(a.codigo, ', ') FROM ${MAQUINAS.replace(' WHERE', ' JOIN activos a ON a.id = m.activo_id WHERE')}
           AND a.organizacion_id = ?2), '') AS solo_en
       FROM ${LADOS} x JOIN repuestos r ON r.id = x.otro
       WHERE x.sirve AND ${VALE} AND (NOT EXISTS (SELECT 1 FROM ${MAQUINAS}) OR EXISTS (SELECT 1 FROM ${MAQUINAS}
         AND (m.activo_id = ?4 OR ?4 IS NULL AND m.activo_id IN (SELECT id FROM activos WHERE organizacion_id = ?2))))
       ORDER BY r.codigo`,
    )
    .bind(JSON.stringify(repuestos), org, hoy(), activo)
    .all<Equivalente & { de: number }>();
  for (const { de, ...e } of results) fuera.set(de, [...(fuera.get(de) ?? []), e]);
  return fuera;
}

async function existe(db: D1Database, id: number): Promise<string> {
  const r = await db.prepare('SELECT codigo FROM repuestos WHERE id = ?').bind(id).first<{ codigo: string }>();
  return r ? r.codigo : fail(404, 'Ese repuesto no existe');
}

equivalentes.get('/repuestos/:id/equivalentes', async (c) => {
  const db = c.env.DB;
  const id = param(c);
  const u = c.get('user');
  await existe(db, id);
  const { results } = await db
    .prepare(
      `SELECT ${COLUMNAS('?2')}, x.condiciones, x.sirve, x.al_reves, x.estado, x.hasta, x.motivo, x.propuesta, x.decidida,
         p.nombre AS propuso, d.nombre AS decidio, (${VALE}) AS vale,
         (SELECT json_group_array(json_object('id', a.id, 'codigo', a.codigo))
            FROM ${MAQUINAS.replace(' WHERE', ' JOIN activos a ON a.id = m.activo_id WHERE')} AND ${filtroActivos(u)}) AS maquinas,
         (SELECT COUNT(*) FROM ${MAQUINAS}) AS total_maquinas,
         (SELECT json_group_array(y.orden_id) FROM orden_reservas y JOIN ordenes o ON o.id = y.orden_id
            JOIN activos a ON a.id = o.activo_id
          WHERE ((y.repuesto_id = x.otro AND y.en_lugar_de = x.de) OR (y.repuesto_id = x.de AND y.en_lugar_de = x.otro))
            AND o.estado NOT IN ('terminada', 'cerrada', 'cancelada') AND ${filtroActivos(u)}) AS ordenes
       FROM ${LADOS} x JOIN repuestos r ON r.id = x.otro
         LEFT JOIN usuarios p ON p.id = x.propuesta_por LEFT JOIN usuarios d ON d.id = x.decidida_por
       ORDER BY x.estado IN ('rechazada', 'revocada'), r.codigo`,
    )
    .bind(JSON.stringify([id]), orgDe(u), hoy())
    .all<
      Omit<Ficha, 'maquinas' | 'ordenes' | 'vale' | 'sentido' | 'otras_maquinas'> & {
        maquinas: string;
        ordenes: string;
        total_maquinas: number;
        vale: 0 | 1;
        sirve: 0 | 1;
        al_reves: 0 | 1;
      }
    >();
  const comun = !enPrueba(u) && !u.derecho.ficticia;
  return reply<'getAlmacenRepuestosByIdEquivalentes'>(c, {
    equivalentes: results.map(({ maquinas, ordenes, total_maquinas, vale, sirve, al_reves, ...x }) => {
      const suyas = JSON.parse(maquinas) as Ficha['maquinas'];
      return {
        ...x,
        sentido: sirve && al_reves ? 'ambos' : sirve ? 'sirve' : 'al_reves',
        vale: Boolean(vale),
        maquinas: suyas,
        otras_maquinas: total_maquinas - suyas.length,
        ordenes: JSON.parse(ordenes) as number[],
      };
    }),
    puede_proponer: comun && tiene(u, 'almacen.gestionar'),
    puede_decidir: comun && tiene(u, 'catalogos.gestionar'),
  });
});

/** Propone que dos repuestos sirvan uno por otro, o cambia lo propuesto. Cambiarlo obliga a darlo por bueno otra vez. */
equivalentes.put('/repuestos/:id/equivalentes/:otro', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  requireCatalogoComun(c);
  const db = c.env.DB;
  const u = c.get('user');
  const [id, otro] = [param(c), param(c, 'otro')];
  if (id === otro) fail(400, 'Un repuesto no es equivalente de sí mismo');
  const codigos = [await existe(db, id), await existe(db, otro)] as const;
  await sinJuntar(db, id, otro);
  const b = await readOpBody<'putAlmacenRepuestosByIdEquivalentesByOtro'>(c);
  const visto = oneOf(b.sentido, ['ambos', 'sirve', 'al_reves'] as const, 'Sentido');
  const condiciones = optionalText(b.condiciones, 500);
  const hasta = optionalDate(b.hasta, 'Hasta cuándo vale');
  if (hasta && hasta < hoy()) fail(400, 'Esa fecha ya ha pasado');
  const activos = [
    ...new Set(
      (Array.isArray(b.activos) ? b.activos : []).map((a) => optionalId(a, 'Máquina') ?? fail(400, 'Máquina')),
    ),
  ];
  const ve = `SELECT a.id FROM activos a WHERE ${filtroActivos(u)}`;
  const n = await db
    .prepare(`SELECT COUNT(*) AS n FROM json_each(?) j WHERE j.value IN (${ve})`)
    .bind(JSON.stringify(activos))
    .first<{ n: number }>();
  if (n!.n !== activos.length) fail(400, 'Alguna de esas máquinas no existe');
  const medidas = await db
    .prepare('SELECT COUNT(DISTINCT unidad) AS n FROM repuestos WHERE id IN (?, ?)')
    .bind(id, otro)
    .first<{ n: number }>();
  if (medidas!.n > 1) fail(409, 'Se cuentan en unidades distintas: no se puede cambiar uno por otro');
  const [a, z] = id < otro ? [id, otro] : [otro, id];
  // `sirve` es que el otro vale en lugar de este.
  const sentido = visto === 'ambos' ? 'ambos' : (visto === 'sirve') === (otro === z) ? 'b_por_a' : 'a_por_b';
  const directa = tiene(u, 'catalogos.gestionar');
  const ahora = nowStamp();
  await db.batch([
    db
      .prepare(
        `INSERT INTO repuesto_equivalentes (repuesto_a, repuesto_b, sentido, estado, condiciones, hasta, propuesta,
           propuesta_por, decidida, decidida_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (repuesto_a, repuesto_b) DO UPDATE SET sentido = excluded.sentido, estado = excluded.estado,
           condiciones = excluded.condiciones, hasta = excluded.hasta, propuesta = excluded.propuesta, motivo = '',
           propuesta_por = excluded.propuesta_por, decidida = excluded.decidida, decidida_por = excluded.decidida_por`,
      )
      .bind(
        ...[a, z, sentido, directa ? 'valida' : 'propuesta', condiciones, hasta, ahora, u.id],
        ...[directa ? ahora : null, directa ? u.id : null],
      ),
    // Las máquinas de otra organización que no se ven siguen como estaban.
    db
      .prepare(
        `DELETE FROM repuesto_equivalente_maquinas WHERE repuesto_a = ? AND repuesto_b = ? AND activo_id IN (${ve})`,
      )
      .bind(a, z),
    db
      .prepare(
        'INSERT INTO repuesto_equivalente_maquinas (repuesto_a, repuesto_b, activo_id) SELECT ?, ?, value FROM json_each(?)',
      )
      .bind(a, z, JSON.stringify(activos)),
    auditar(c, {
      ...{ accion: 'repuesto.equivalente', modulo: 'almacen', objeto: `repuesto:${String(id)}` },
      detalle: `${directa ? 'Vale' : 'Se propone'} ${
        visto === 'al_reves' ? `${codigos[0]} por ${codigos[1]}` : `${codigos[1]} por ${codigos[0]}`
      }${visto === 'ambos' ? ' y al revés' : ''}${condiciones ? `. ${condiciones}` : ''}`,
    }),
  ]);
  return reply<'putAlmacenRepuestosByIdEquivalentesByOtro'>(c, { ok: true });
});

const PASA = { validar: 'valida', rechazar: 'rechazada', revocar: 'revocada' } as const;
/** Darlo por bueno, rechazarlo o dejar de darlo por bueno. Lo que ya se gastó o se reservó no se toca. */
equivalentes.post('/repuestos/:id/equivalentes/:otro/estado', async (c) => {
  requirePermiso(c, 'catalogos.gestionar');
  requireCatalogoComun(c);
  const db = c.env.DB;
  const [id, otro] = [param(c), param(c, 'otro')];
  const [a, z] = id < otro ? [id, otro] : [otro, id];
  const x =
    (await db
      .prepare(
        `SELECT x.estado, ra.codigo AS a, rb.codigo AS b FROM repuesto_equivalentes x
           JOIN repuestos ra ON ra.id = x.repuesto_a JOIN repuestos rb ON rb.id = x.repuesto_b
         WHERE x.repuesto_a = ? AND x.repuesto_b = ?`,
      )
      .bind(a, z)
      .first<{ estado: string; a: string; b: string }>()) ?? fail(404, 'No están apuntados como equivalentes');
  const b = await readOpBody<'postAlmacenRepuestosByIdEquivalentesByOtroEstado'>(c);
  const accion = oneOf(b.accion, ['validar', 'rechazar', 'revocar'] as const, 'Qué se hace');
  if (x.estado !== (accion === 'revocar' ? 'valida' : 'propuesta'))
    fail(409, 'Ya no está como lo veías: ábrelo otra vez');
  const motivo = accion === 'validar' ? optionalText(b.motivo, 300) : text(b.motivo, 'por qué', 300);
  await db.batch([
    exigir(
      db,
      '(SELECT estado FROM repuesto_equivalentes WHERE repuesto_a = ? AND repuesto_b = ?) = ?',
      ...[a, z, x.estado],
    ),
    db
      .prepare(
        `UPDATE repuesto_equivalentes SET estado = ?, motivo = ?, decidida = ?, decidida_por = ?
         WHERE repuesto_a = ? AND repuesto_b = ?`,
      )
      .bind(PASA[accion], motivo, nowStamp(), c.get('user').id, a, z),
    auditar(c, {
      ...{ accion: 'repuesto.equivalente', modulo: 'almacen', objeto: `repuesto:${String(id)}`, motivo },
      detalle: `${x.a} y ${x.b}: ${PASA[accion]}`,
    }),
  ]);
  return reply<'postAlmacenRepuestosByIdEquivalentesByOtroEstado'>(c, { ok: true });
});
