import type { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, optionalId, param } from '../../../shared/http.ts';
import { SQL_MANO_OBRA, SQL_REPUESTOS } from '../../costes/domain/coste.ts';
import type { buscar as Buscar } from './http.ts';

/** La no conformidad que arregla la orden `o`, una sola: la que se ha apuntado o, si no, desde la que se pidió. */
export const NC_DE_ORDEN = `COALESCE((SELECT m.no_conformidad_id FROM no_conformidad_ordenes m WHERE m.orden_id = o.id),
  (SELECT MIN(t.no_conformidad_id) FROM no_conformidad_peticiones t WHERE t.orden_id = o.id))`;
/** Lo que ha costado una orden, con sus repuestos aunque no se haya cerrado todavía. */
export const COSTE_ORDEN = `(${SQL_MANO_OBRA} + MAX(${SQL_REPUESTOS}, COALESCE(o.coste_materiales, 0)) + COALESCE(o.coste_externo, 0))`;

type Coste = OpResponse<'getNoConformidadesByIdCoste'>;
const r2 = (n: number) => Math.round(n * 100) / 100;

export function rutasCoste(app: Hono<AppEnv>, { buscar }: { buscar: typeof Buscar }): void {
  app.get('/:id/coste', async (c) => {
    const x = await buscar(c);
    const u = c.get('user');
    const ve = tiene(u, 'costes.ver');
    const db = c.env.DB;
    const [ordenes, gastos] = await Promise.all([
      db
        .prepare(
          `SELECT o.id, o.titulo, o.estado, a.codigo AS activo_codigo, ${ve ? COSTE_ORDEN : 'NULL'} AS importe,
             EXISTS (SELECT 1 FROM no_conformidad_ordenes m WHERE m.orden_id = o.id) AS apuntada
           FROM ordenes o JOIN activos a ON a.id = o.activo_id
           WHERE o.id IN (SELECT orden_id FROM no_conformidad_ordenes WHERE no_conformidad_id = ?1
               UNION SELECT orden_id FROM no_conformidad_peticiones WHERE no_conformidad_id = ?1)
             AND ${NC_DE_ORDEN} = ?1 AND o.estado <> 'cancelada' AND ${filtroActivos(u)} ORDER BY o.id`,
        )
        .bind(x.id)
        .all<Omit<Coste['ordenes'][number], 'apuntada'> & { apuntada: 0 | 1 }>(),
      ve
        ? db
            .prepare(
              `SELECT id, fecha, concepto, clase, importe, estimado FROM cargos
               WHERE no_conformidad_id = ? AND anulado IS NULL ORDER BY fecha, id`,
            )
            .bind(x.id)
            .all<Omit<Coste['gastos'][number], 'estimado'> & { estimado: 0 | 1 }>()
        : { results: [] },
    ]);
    const suma = (vuelve: boolean) =>
      gastos.results.reduce((s, g) => s + ((g.clase === 'recuperacion') === vuelve ? g.importe : 0), 0);
    return reply<'getNoConformidadesByIdCoste'>(c, {
      ordenes: ordenes.results.map((o) => ({
        ...{ ...o, apuntada: Boolean(o.apuntada) },
        importe: o.importe === null ? null : r2(o.importe),
      })),
      gastos: gastos.results.map((g) => ({ ...g, estimado: Boolean(g.estimado) })),
      gastado: ve ? r2(ordenes.results.reduce((s, o) => s + (o.importe ?? 0), 0) + suma(false)) : null,
      recuperado: ve ? r2(suma(true)) : null,
      puede_ordenes: tiene(u, 'ordenes.planificar') && x.estado !== 'duplicada',
      puede_gastos: tiene(u, 'costes.gestionar') && x.estado !== 'duplicada',
    });
  });

  app.post('/:id/ordenes', async (c) => {
    requirePermiso(c, 'ordenes.planificar');
    const x = await buscar(c);
    if (x.estado === 'duplicada') fail(409, 'Está repetida: apúntala en la que sigue');
    const db = c.env.DB;
    const u = c.get('user');
    const b = await readOpBody<'postNoConformidadesByIdOrdenes'>(c);
    const orden = optionalId(b.orden_id, 'Orden') ?? fail(400, 'Falta la orden');
    const o =
      (await db
        .prepare(
          `SELECT o.estado, (SELECT n.referencia FROM no_conformidades n WHERE n.id = ${NC_DE_ORDEN}) AS ya
           FROM ordenes o JOIN activos a ON a.id = o.activo_id WHERE o.id = ? AND ${filtroActivos(u)}`,
        )
        .bind(orden)
        .first<{ estado: string; ya: string | null }>()) ?? fail(400, 'Esa orden no existe');
    if (o.estado === 'cancelada') fail(400, 'Esa orden está cancelada');
    if (o.ya !== null) fail(409, `La orden ${String(orden)} ya cuenta en la no conformidad ${o.ya}`);
    await db.batch([
      db
        .prepare(
          'INSERT INTO no_conformidad_ordenes (no_conformidad_id, orden_id, creado, creado_por) VALUES (?, ?, ?, ?)',
        )
        .bind(x.id, orden, nowStamp(), u.id),
      auditar(c, {
        ...{ accion: 'calidad.orden', modulo: 'mejora', objeto: `no_conformidad:${String(x.id)}` },
        detalle: `Orden ${String(orden)}`,
      }),
    ]);
    return reply<'postNoConformidadesByIdOrdenes'>(c, { ok: true }, 201);
  });

  app.delete('/:id/ordenes/:orden', async (c) => {
    requirePermiso(c, 'ordenes.planificar');
    const x = await buscar(c);
    const orden = param(c, 'orden');
    const r = await c.env.DB.prepare('DELETE FROM no_conformidad_ordenes WHERE no_conformidad_id = ? AND orden_id = ?')
      .bind(x.id, orden)
      .run();
    if (!r.meta.changes) fail(404, 'Esa orden no está apuntada aquí');
    await auditar(c, {
      ...{ accion: 'calidad.orden', modulo: 'mejora', objeto: `no_conformidad:${String(x.id)}` },
      detalle: `Quitada la orden ${String(orden)}`,
    }).run();
    return reply<'deleteNoConformidadesByIdOrdenesByOrden'>(c, { ok: true });
  });
}
