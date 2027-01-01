import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, optionalId, optionalInteger } from '../../../shared/http.ts';
import type { Notificacion } from '../../notificaciones/infra/notificar.ts';
import { lunesDe } from '../../plan/domain/semana.ts';
import { abrirRecuento } from './recuentos.ts';

/**
 * Contar el almacén por partes (ADR 0182): cada repuesto se cuenta cada cierto tiempo, según si es crítico o su clase
 * ABC. Aquí se ve qué toca y se abre un recuento solo con eso. Se monta en /api/almacen.
 */
export const ciclo = new Hono<AppEnv>();

type Ciclo = OpResponse<'getAlmacenRecuentosCiclo'>;
type Regla = keyof Ciclo['reglas'];
const REGLAS = {
  dias_criticos: 'Críticos',
  dias_a: 'Clase A',
  dias_b: 'Clase B',
  dias_c: 'Clase C',
  dias_resto: 'El resto',
} satisfies Record<Regla, string>;
const CLAVES = Object.keys(REGLAS) as Regla[];
const NINGUNA = Object.fromEntries(CLAVES.map((k) => [k, null])) as Ciclo['reglas'];

/**
 * Lo que hay en cada almacén de la organización ?1 con su grupo y si toca contarlo el día ?2. Un repuesto está en un
 * solo grupo: el de los críticos, si se cuentan aparte, o el de su clase en la última clasificación ABC guardada. Un
 * recuento sin cerrar no vale como contado.
 */
const TOCA = `SELECT y.*, CASE WHEN y.dias IS NULL THEN 0 WHEN y.ultimo IS NULL THEN 1
    ELSE date(y.ultimo, '+' || y.dias || ' days') <= ?2 END AS toca
  FROM (SELECT z.*, CASE z.grupo WHEN 'dias_criticos' THEN k.dias_criticos WHEN 'dias_a' THEN k.dias_a
      WHEN 'dias_b' THEN k.dias_b WHEN 'dias_c' THEN k.dias_c ELSE k.dias_resto END AS dias
    FROM (SELECT e.almacen_id, al.nombre AS almacen, al.organizacion_id, e.repuesto_id,
        CASE WHEN r.critico = 1 AND c.dias_criticos IS NOT NULL THEN 'dias_criticos'
          ELSE COALESCE((SELECT 'dias_' || lower(COALESCE(l.clase_revisada, l.clase)) FROM abc_lineas l
            WHERE l.repuesto_id = e.repuesto_id
              AND l.calculo_id = (SELECT MAX(id) FROM abc_calculos WHERE organizacion_id = ?1)), 'dias_resto') END AS grupo,
        (SELECT MAX(l.contada_en) FROM recuento_lineas l JOIN recuentos x ON x.id = l.recuento_id
          WHERE l.repuesto_id = e.repuesto_id AND x.almacen_id = e.almacen_id AND x.estado = 'cerrado'
            AND l.contada IS NOT NULL) AS ultimo
      FROM almacenes al JOIN existencias e ON e.almacen_id = al.id JOIN repuestos r ON r.id = e.repuesto_id
        LEFT JOIN almacen_ciclos c ON c.organizacion_id = al.organizacion_id
      WHERE al.organizacion_id = ?1 AND al.activo = 1 AND e.cantidad <> 0) z
    LEFT JOIN almacen_ciclos k ON k.organizacion_id = z.organizacion_id) y`;

const hoyEs = () => nowStamp().slice(0, 10);

ciclo.get('/recuentos/ciclo', async (c) => {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const hoy = hoyEs();
  const [reglas, grupos, almacenes] = await db.batch<Record<string, unknown>>([
    db.prepare(`SELECT ${CLAVES.join(', ')} FROM almacen_ciclos WHERE organizacion_id = ?`).bind(org),
    // La exactitud es la de lo contado en el último año: de cada 100 veces, cuántas coincidía.
    db
      .prepare(
        `SELECT t.grupo, COUNT(*) AS articulos, SUM(t.toca) AS tocan, SUM(t.ultimo IS NULL) AS nunca,
           SUM((SELECT COUNT(*) FROM recuento_lineas l JOIN recuentos x ON x.id = l.recuento_id
             WHERE l.repuesto_id = t.repuesto_id AND x.almacen_id = t.almacen_id AND x.estado = 'cerrado'
               AND l.contada_en >= date(?2, '-1 year'))) AS contados,
           SUM((SELECT COUNT(*) FROM recuento_lineas l JOIN recuentos x ON x.id = l.recuento_id
             WHERE l.repuesto_id = t.repuesto_id AND x.almacen_id = t.almacen_id AND x.estado = 'cerrado'
               AND l.contada_en >= date(?2, '-1 year') AND l.contada = l.habia)) AS bien
         FROM (${TOCA}) t GROUP BY t.grupo`,
      )
      .bind(org, hoy),
    db
      .prepare(
        `SELECT t.almacen_id, t.almacen, SUM(t.toca) AS tocan FROM (${TOCA}) t
         GROUP BY t.almacen_id HAVING SUM(t.toca) > 0 ORDER BY tocan DESC, t.almacen`,
      )
      .bind(org, hoy),
  ]);
  const de = new Map(grupos!.results.map((g) => [g.grupo as Regla, g as unknown as Ciclo['grupos'][number]]));
  return reply<'getAlmacenRecuentosCiclo'>(c, {
    reglas: (reglas!.results[0] as Ciclo['reglas'] | undefined) ?? NINGUNA,
    grupos: CLAVES.map((grupo) => de.get(grupo) ?? { grupo, articulos: 0, tocan: 0, nunca: 0, contados: 0, bien: 0 }),
    almacenes: almacenes!.results as Ciclo['almacenes'],
  });
});

ciclo.put('/recuentos/ciclo', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const b = await readOpBody<'putAlmacenRecuentosCiclo'>(c);
  const dias = CLAVES.map((k) => optionalInteger(b[k], REGLAS[k], 1, 1825));
  await db.batch([
    db
      .prepare(
        `INSERT INTO almacen_ciclos (organizacion_id, ${CLAVES.join(', ')}) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (organizacion_id) DO UPDATE SET ${CLAVES.map((k) => `${k} = excluded.${k}`).join(', ')}`,
      )
      .bind(org, ...dias),
    auditar(c, {
      ...{ organizacion_id: org, accion: 'almacen.ciclo', modulo: 'almacen', objeto: 'almacen_ciclos' },
      detalle: CLAVES.map((k, i) => `${REGLAS[k]}: ${dias[i] === null ? 'no' : `${dias[i]} días`}`).join('. '),
    }),
  ]);
  return reply<'putAlmacenRecuentosCiclo'>(c, { ok: true });
});

/** Abre un recuento con lo que toca: primero lo crítico y lo que más vale y, de cada grupo, lo que lleva más sin contar. */
ciclo.post('/recuentos/ciclo', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const b = await readOpBody<'postAlmacenRecuentosCiclo'>(c);
  const almacen = optionalId(b.almacen_id, 'Almacén') ?? fail(400, 'Elige el almacén');
  const cuantos = optionalInteger(b.cuantos, 'Cuántos', 1, 500) ?? 20;
  const hoy = hoyEs();
  const { results } = await c.env.DB.prepare(
    `SELECT t.repuesto_id AS id FROM (${TOCA}) t WHERE t.toca = 1 AND t.almacen_id = ?3
     ORDER BY CASE t.grupo WHEN 'dias_criticos' THEN 0 WHEN 'dias_a' THEN 1 WHEN 'dias_b' THEN 2 WHEN 'dias_c' THEN 3
       ELSE 4 END, t.ultimo IS NOT NULL, t.ultimo, t.repuesto_id LIMIT ?4`,
  )
    .bind(orgDe(c.get('user')), hoy, almacen, cuantos)
    .all<{ id: number }>();
  if (!results.length) fail(409, 'En ese almacén no toca contar nada');
  const nombre = `Por partes, ${hoy.split('-').reverse().join('/')}`;
  const id = await abrirRecuento(c, { almacen, nombre, zona: '', solo: results.map((x) => x.id) });
  return reply<'postAlmacenRecuentosCiclo'>(c, { id }, 201);
});

/** Una vez por semana, a quien lleva el almacén: cuántos repuestos toca contar. */
export async function avisosDeCiclo(db: D1Database, hoy: string): Promise<Notificacion[]> {
  const { results: orgs } = await db
    .prepare(
      `SELECT organizacion_id AS id FROM almacen_ciclos
       WHERE COALESCE(dias_criticos, dias_a, dias_b, dias_c, dias_resto) IS NOT NULL ORDER BY organizacion_id`,
    )
    .all<{ id: number }>();
  if (!orgs.length) return [];
  const cuentas = await db.batch<{ n: number | null }>(
    orgs.map((o) => db.prepare(`SELECT SUM(t.toca) AS n FROM (${TOCA}) t`).bind(o.id, hoy)),
  );
  return orgs.flatMap((o, i) => {
    const n = cuentas[i]!.results[0]?.n ?? 0;
    return n
      ? [
          {
            ...{ para: 'almacen.gestionar' as const, organizacion: o.id, tipo: 'material' as const },
            texto: n === 1 ? 'Toca contar 1 repuesto del almacén' : `Toca contar ${n} repuestos del almacén`,
            ...{ enlace: '/almacen/recuentos', clave: `ciclo:${o.id}:${lunesDe(hoy)}` },
          },
        ]
      : [];
  });
}
