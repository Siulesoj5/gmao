import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, filtroActivos, orgDe, tiene } from '../../../shared/acceso.ts';
import { type OpResponse, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, optionalId, param } from '../../../shared/http.ts';
import { noConformidadesVisibles } from '../../calidad/infra/http.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import type { Tiempos } from '../../servicios/domain/tiempos.ts';
import {
  type Falta,
  faltasDePedido,
  faltasDeRecepcion,
  faltasDeTiempo,
  type Pedido,
  type Recibido,
} from '../domain/incumplimientos.ts';

/**
 * Lo que un proveedor no ha cumplido en el último año, de un contrato o de todo. No se apunta dos veces: sale de los
 * tiempos, las recepciones y los pedidos, y de cada cosa se dice si ya tiene su no conformidad. Se monta en
 * /api/proveedores.
 */
export const incumplimientos = new Hono<AppEnv>();
incumplimientos.use('*', conPermiso('proveedores.ver'));

type Linea = OpResponse<'getProveedoresByIdIncumplimientos'>['lista'][number];
interface DeOrden {
  orden_id: number;
  titulo: string;
  cobertura_id: number | null;
}

incumplimientos.get('/:id/incumplimientos', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const id = param(c);
  const cobertura = optionalId(c.req.query('cobertura_id') || null, 'Contrato');
  if (!(await db.prepare('SELECT 1 FROM proveedores WHERE id = ?').bind(id).first()))
    fail(404, 'Ese proveedor no existe');
  const ahora = nowStamp();
  const hoy = ahora.slice(0, 10);
  const desde = sumarDias(hoy, -365);
  const veOrdenes = tiene(u, 'ordenes.ver_todas');
  const ninguna = { results: [] };
  const ORDEN = `o.id AS orden_id, o.titulo, o.cobertura_id`;
  const MIAS = `JOIN activos a ON a.id = o.activo_id LEFT JOIN coberturas x ON x.id = o.cobertura_id`;
  const FILTRO = `a.organizacion_id = ?2 AND ${filtroActivos(u)} AND o.estado <> 'cancelada'
    AND (?4 IS NULL OR o.cobertura_id = ?4)`;
  const [tiempos, recibidos, pedidos, abiertas] = await Promise.all([
    veOrdenes
      ? db
          .prepare(
            `SELECT ${ORDEN}, t.avisado, t.llega, t.resuelve, t.espera_horas, t.horas_llegada, t.horas_solucion
             FROM orden_tiempos_proveedor t JOIN ordenes o ON o.id = t.orden_id ${MIAS}
             WHERE COALESCE(x.proveedor_id, o.proveedor_id) = ?1 AND t.avisado >= ?3 AND ${FILTRO}`,
          )
          .bind(id, orgDe(u), desde, cobertura)
          .all<Tiempos & DeOrden>()
      : ninguna,
    veOrdenes
      ? db
          .prepare(
            `SELECT ${ORDEN}, r.resultado, r.falta, COALESCE(k.criterios, '') AS criterios, r.creado
             FROM orden_recepciones r JOIN ordenes o ON o.id = r.orden_id ${MIAS}
             LEFT JOIN orden_criterios k ON k.orden_id = o.id
             WHERE r.proveedor_id = ?1 AND r.creado >= ?3 AND r.resultado <> 'todo' AND ${FILTRO}`,
          )
          .bind(id, orgDe(u), desde, cobertura)
          .all<Recibido & DeOrden>()
      : ninguna,
    // Un pedido de material no va con un contrato de mantenimiento.
    tiene(u, 'almacen.ver') && cobertura === null
      ? db
          .prepare(
            `SELECT p.id, p.fecha_pedido, p.fecha_prevista, p.fecha_recepcion, p.incidencia FROM pedidos p
             WHERE p.proveedor_id = ? AND p.organizacion_id = ? AND p.fecha_pedido >= ?
               AND p.estado NOT IN ('borrador', 'cancelado')`,
          )
          .bind(id, orgDe(u), desde)
          .all<Pedido & { id: number }>()
      : ninguna,
    veOrdenes
      ? db
          .prepare(
            `SELECT x.id, x.referencia, x.estado, x.orden_id FROM no_conformidades x
             LEFT JOIN activos a ON a.id = x.activo_id
             WHERE x.proveedor_id = ? AND x.orden_id IS NOT NULL AND ${noConformidadesVisibles(u)}
             ORDER BY x.estado = 'abierta', x.id`,
          )
          .bind(id)
          .all<{ id: number; referencia: string; estado: string; orden_id: number }>()
      : ninguna,
  ]);
  const suya = new Map(abiertas.results.map((x) => [x.orden_id, x]));
  const deOrden = (o: DeOrden, faltas: Falta[]): Linea[] =>
    faltas.map((f) => {
      const n = suya.get(o.orden_id);
      return {
        ...f,
        ...{ orden_id: o.orden_id, pedido_id: null, de: `Orden ${o.orden_id}, ${o.titulo}` },
        no_conformidad_id: n?.id ?? null,
        no_conformidad: n ? n.referencia || String(n.id) : null,
        no_conformidad_abierta: n?.estado === 'abierta',
      };
    });
  const lista: Linea[] = [
    ...tiempos.results.flatMap((t) => deOrden(t, faltasDeTiempo(t, ahora))),
    ...recibidos.results.flatMap((r) => deOrden(r, faltasDeRecepcion(r))),
    ...pedidos.results.flatMap((p) =>
      faltasDePedido(p, hoy).map((f) => ({
        ...f,
        ...{ orden_id: null, pedido_id: p.id, de: `Pedido ${p.id}` },
        ...{ no_conformidad_id: null, no_conformidad: null, no_conformidad_abierta: false },
      })),
    ),
  ].sort((a, b) => b.fecha.localeCompare(a.fecha));
  return reply<'getProveedoresByIdIncumplimientos'>(c, {
    lista,
    trabajos: new Set([...tiempos.results, ...recibidos.results].map((x) => x.orden_id)).size,
    pedidos: pedidos.results.length,
  });
});
