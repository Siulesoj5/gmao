import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import { SQL_COSTE_TOTAL } from '../domain/coste.ts';
import { comprobarPartes, segunPartes } from '../domain/reparto.ts';

/**
 * El coste de una orden repartido entre varias máquinas o centros de coste: una avería del compresor que alimenta a
 * tres. El total no cambia. Se monta en /api/costes.
 */
export const reparto = new Hono<AppEnv>();
type Reparto = OpResponse<'getCostesOrdenesByIdReparto'>;

async function buscar(c: Context<AppEnv>) {
  return (
    (await c.env.DB.prepare(
      `SELECT o.id, o.estado, a.codigo, a.organizacion_id, ${SQL_COSTE_TOTAL} AS coste, x.motivo, x.creado, u.nombre AS usuario
       FROM ordenes o JOIN activos a ON a.id = o.activo_id LEFT JOIN orden_repartos x ON x.orden_id = o.id
       LEFT JOIN usuarios u ON u.id = x.usuario_id WHERE o.id = ? AND ${filtroActivos(c.get('user'))}`,
    )
      .bind(param(c))
      .first<{
        id: number;
        estado: string;
        codigo: string;
        organizacion_id: number;
        coste: number;
        motivo: string | null;
        creado: string | null;
        usuario: string | null;
      }>()) ?? fail(404, 'Esa orden no existe')
  );
}

/** Las partes, con el nombre solo de las máquinas que esa persona ve. */
async function partesDe(c: Context<AppEnv>, orden: number, coste: number): Promise<Reparto['partes']> {
  const { results } = await c.env.DB.prepare(
    `SELECT x.activo_id, x.centro_coste, x.pct, a.id AS ve,
       COALESCE(a.codigo || ' · ' || a.nombre, cc.nombre, 'Otra máquina') AS nombre
     FROM orden_reparto_partes x LEFT JOIN activos a ON a.id = x.activo_id AND ${filtroActivos(c.get('user'))}
     LEFT JOIN centros_coste cc ON cc.codigo = x.centro_coste WHERE x.orden_id = ? ORDER BY x.id`,
  )
    .bind(orden)
    .all<{ activo_id: number | null; centro_coste: string | null; pct: number; ve: number | null; nombre: string }>();
  const importes = segunPartes(
    coste,
    results.map((p) => p.pct),
  );
  return results.map(({ ve, ...p }, i) => ({ ...p, activo_id: ve, importe: importes[i]! }));
}

reparto.get('/ordenes/:id/reparto', async (c) => {
  const o = await buscar(c);
  const coste = Math.round(o.coste * 100) / 100;
  return reply<'getCostesOrdenesByIdReparto'>(c, {
    ...{ coste, motivo: o.motivo, usuario: o.usuario, creado: o.creado },
    partes: o.motivo === null ? [] : await partesDe(c, o.id, coste),
    puede_repartir: tiene(c.get('user'), 'costes.gestionar') && o.estado !== 'aviso' && o.estado !== 'cancelada',
  });
});

/** Cambiarlo entero. Sin partes, vuelve a contar todo en la máquina de la orden. */
reparto.put('/ordenes/:id/reparto', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const o = await buscar(c);
  if (o.estado === 'aviso' || o.estado === 'cancelada') fail(409, 'Esa orden no tiene costes que repartir');
  const b = await readOpBody<'putCostesOrdenesByIdReparto'>(c);
  const partes = (b.partes ?? fail(400, 'Faltan las partes')).map((p) => ({
    activo_id: optionalId(p.activo_id, 'Máquina'),
    centro_coste: optionalText(p.centro_coste, 40) || null,
    pct: Number(p.pct),
  }));
  comprobarPartes(partes);
  const motivo = text(b.motivo, 'por qué', 300);
  if (!partes.length && o.motivo === null) fail(409, 'Esta orden no está repartida');
  const hay = await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM activos a WHERE a.id IN (SELECT value ->> 'activo_id' FROM json_each(?1))
           AND a.organizacion_id = ?2 AND ${filtroActivos(u)})
         + (SELECT COUNT(*) FROM centros_coste WHERE codigo IN (SELECT value ->> 'centro_coste' FROM json_each(?1))) AS n`,
    )
    .bind(JSON.stringify(partes), o.organizacion_id)
    .first<number>('n');
  if (hay !== partes.length) fail(400, 'Hay una máquina o un centro de coste que no existe');
  const antes = await partesDe(c, o.id, 0);
  const dice = (
    l: readonly { nombre?: string; activo_id: number | null; centro_coste: string | null; pct: number }[],
  ) =>
    l.length
      ? l.map((p) => `${p.pct} % ${p.nombre ?? p.centro_coste ?? `máquina ${p.activo_id}`}`).join(', ')
      : 'sin repartir';
  await db.batch([
    db.prepare('DELETE FROM orden_reparto_partes WHERE orden_id = ?').bind(o.id),
    db.prepare('DELETE FROM orden_repartos WHERE orden_id = ?').bind(o.id),
    ...(partes.length
      ? [
          db
            .prepare('INSERT INTO orden_repartos (orden_id, motivo, usuario_id, creado) VALUES (?, ?, ?, ?)')
            .bind(o.id, motivo, u.id, nowStamp()),
          db
            .prepare(
              `INSERT INTO orden_reparto_partes (orden_id, activo_id, centro_coste, pct)
               SELECT ?, value ->> 'activo_id', value ->> 'centro_coste', value ->> 'pct' FROM json_each(?)`,
            )
            .bind(o.id, JSON.stringify(partes)),
        ]
      : []),
    auditar(c, {
      ...{ accion: 'costes.reparto', modulo: 'costes', objeto: `orden:${o.id}`, motivo },
      detalle: `Antes: ${dice(antes)}. Ahora: ${dice(partes)}`.slice(0, 500),
    }),
  ]);
  return reply<'putCostesOrdenesByIdReparto'>(c, { ok: true });
});
