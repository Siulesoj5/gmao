import { permisosDeReserva } from '../../almacen/infra/protegido.ts';
import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requireModulo, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { optionalId, param } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { equivalentesDe } from '../../almacen/infra/equivalentes.ts';
import { disponibleEnOrganizacion, sinJuntar } from '../../almacen/infra/stock.ts';
import type { Estado } from '../domain/estados.ts';
import { buscarOrden } from './d1-repo.ts';

/** Lo que falta para una orden y qué se puede poner en su lugar (ADR 0190). Se monta en /api/ordenes. */
export const equivalentesDeOrden = new Hono<AppEnv>();
const SIN_TERMINAR: readonly Estado[] = ['pendiente', 'asignada', 'en_curso', 'en_espera'];
const SACADA = `COALESCE((SELECT SUM(-m.cantidad) FROM movimientos m
  WHERE m.orden_id = x.orden_id AND m.repuesto_id = x.repuesto_id), 0)`;
const r4 = (n: number) => Math.round(n * 10_000) / 10_000;

equivalentesDeOrden.get('/:id/equivalentes', async (c) => {
  requireModulo(c, 'almacen');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const o = await buscarOrden(db, param(c), u);
  if (!SIN_TERMINAR.includes(o.estado as Estado)) return reply<'getOrdenesByIdEquivalentes'>(c, []);
  const { results } = await db
    .prepare(
      `SELECT x.repuesto_id, r.codigo, r.unidad, x.cantidad - ${SACADA} AS pide
       FROM orden_reservas x JOIN repuestos r ON r.id = x.repuesto_id
       WHERE x.orden_id = ? AND x.cantidad > ${SACADA} ORDER BY r.codigo LIMIT 30`,
    )
    .bind(o.id)
    .all<{ repuesto_id: number; codigo: string; unidad: string; pide: number }>();
  const mapa = await equivalentesDe(
    db,
    org,
    results.map((x) => x.repuesto_id),
    o.activo_id,
  );
  // Solo se mira cuánto hay de lo que se puede cambiar.
  const faltan = [];
  for (const x of results) {
    const otros = (mapa.get(x.repuesto_id) ?? []).filter((e) => e.disponible >= x.pide - 0.0001);
    if (!otros.length) continue;
    // Uno dado de baja no se puede reservar: no hay.
    const hay = await disponibleEnOrganizacion(db, x.repuesto_id, org, o.id).catch(() => 0);
    if (hay < x.pide - 0.0001) faltan.push({ ...x, pide: r4(x.pide), hay: Math.max(0, hay), equivalentes: otros });
  }
  return reply<'getOrdenesByIdEquivalentes'>(c, faltan);
});

/** Reserva el equivalente en lugar de lo que falta. Hay que mandar las condiciones que se han leído. */
equivalentesDeOrden.post('/:id/equivalentes', async (c) => {
  requireModulo(c, 'almacen');
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const o = await buscarOrden(db, param(c), u);
  if (!SIN_TERMINAR.includes(o.estado as Estado)) fail(409, 'Solo se cambia en órdenes sin terminar');
  const b = await readOpBody<'postOrdenesByIdEquivalentes'>(c);
  const de = optionalId(b.repuesto_id, 'Repuesto') ?? fail(400, 'Falta el repuesto');
  const por = optionalId(b.equivalente_id, 'Equivalente') ?? fail(400, 'Falta el equivalente');
  const r =
    (await db
      .prepare(
        `SELECT r.codigo, x.cantidad, ${SACADA} AS sacada FROM orden_reservas x JOIN repuestos r ON r.id = x.repuesto_id
         WHERE x.orden_id = ? AND x.repuesto_id = ?`,
      )
      .bind(o.id, de)
      .first<{ codigo: string; cantidad: number; sacada: number }>()) ?? fail(404, 'Esa orden no tiene reservado eso');
  const pide = r4(r.cantidad - r.sacada);
  if (pide <= 0) fail(409, 'Ya se ha sacado todo');
  const e =
    (await equivalentesDe(db, org, [de], o.activo_id)).get(de)?.find((x) => x.id === por) ??
    fail(409, 'Ese repuesto no está dado por bueno para esta máquina');
  if (b.condiciones !== e.condiciones) fail(409, 'Han cambiado las condiciones: léelas otra vez');
  await sinJuntar(db, por);
  if (e.disponible < pide - 0.0001) fail(409, `No hay bastante de ${e.codigo} (quedan ${String(e.disponible)})`);
  const comprobar = await permisosDeReserva(db, org, { repuesto: por, cantidad: pide, persona: u.id, orden: o });
  await db.batch([
    ...comprobar,
    exigir(
      db,
      '(SELECT cantidad FROM orden_reservas WHERE orden_id = ? AND repuesto_id = ?) = ?',
      ...[o.id, de, r.cantidad],
    ),
    r.sacada > 0
      ? db
          .prepare('UPDATE orden_reservas SET cantidad = ? WHERE orden_id = ? AND repuesto_id = ?')
          .bind(r4(r.sacada), o.id, de)
      : db.prepare('DELETE FROM orden_reservas WHERE orden_id = ? AND repuesto_id = ?').bind(o.id, de),
    db
      .prepare(
        `INSERT INTO orden_reservas (orden_id, repuesto_id, cantidad, reservado_por, en_lugar_de) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (orden_id, repuesto_id) DO UPDATE SET cantidad = round(cantidad + excluded.cantidad, 4),
           reservado_por = excluded.reservado_por, en_lugar_de = excluded.en_lugar_de`,
      )
      .bind(o.id, por, pide, u.id, de),
    auditar(c, {
      ...{ accion: 'orden.equivalente', objeto: `orden:${String(o.id)}` },
      detalle: `${e.codigo} en lugar de ${r.codigo}: ${String(pide)} ${e.unidad}${e.condiciones ? `. Condiciones aceptadas: ${e.condiciones}` : ''}`,
    }),
  ]);
  return reply<'postOrdenesByIdEquivalentes'>(c, { ok: true }, 201);
});
