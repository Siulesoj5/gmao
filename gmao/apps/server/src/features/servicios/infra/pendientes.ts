import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, filtroActivos, orgDe, tiene } from '../../../shared/acceso.ts';
import { type OpResponse, reply } from '../../../shared/contract.ts';
import { nowStamp } from '../../../shared/http.ts';
import { avisarDesde, periodo, type Vigencia } from '../../coberturas/domain/vigencia.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';

/** Lo que hay entre manos con los proveedores. Se monta en /api/externos. */
export const externos = new Hono<AppEnv>();
externos.use('*', conPermiso('proveedores.ver'));

type Pendiente = OpResponse<'getExternosPendientes'>[number];
/** Con cuántos días de adelanto sale lo que viene. */
const ADELANTO = 30;

/**
 * Todo lo que está sin terminar con alguien de fuera, en una lista: lo que ha pasado de fecha, primero. Sale de lo que ya
 * hay en las órdenes, los contratos y los papeles: aquí no se guarda nada.
 */
externos.get('/pendientes', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const hoy = nowStamp().slice(0, 10);
  const pronto = sumarDias(hoy, ADELANTO);
  const f = filtroActivos(u);
  const DE = 'JOIN ordenes o ON o.id = x.orden_id JOIN activos a ON a.id = o.activo_id';
  const ORDEN = "'/ordenes/' || o.id AS ruta, a.codigo || ' · ' || o.titulo AS que";
  const filas = (sql: string, ...v: unknown[]) =>
    db
      .prepare(sql)
      .bind(...v)
      .all<Omit<Pendiente, 'tarde'>>()
      .then((r) => r.results);
  const sql = [
    filas(
      `SELECT CASE WHEN x.dia < ?1 THEN 'visita_pasada' WHEN x.estado = 'propuesta' THEN 'visita_sin' ELSE 'visita' END
         AS clase, p.id AS proveedor_id, p.nombre AS proveedor, x.dia AS fecha, ${ORDEN}
       FROM visitas_proveedor x JOIN proveedores p ON p.id = x.proveedor_id ${DE}
       WHERE x.estado IN ('propuesta', 'confirmada') AND x.dia <= ?2 AND ${f}`,
      hoy,
      pronto,
    ),
    // Terminada y sin decir si se acepta, o con algo por arreglar.
    filas(
      `SELECT CASE WHEN r.id IS NULL THEN 'por_aceptar' ELSE 'por_arreglar' END AS clase, p.id AS proveedor_id,
         p.nombre AS proveedor, r.antes_de AS fecha, ${ORDEN}
       FROM ordenes o JOIN activos a ON a.id = o.activo_id LEFT JOIN coberturas cb ON cb.id = o.cobertura_id
       JOIN proveedores p ON p.id = COALESCE(cb.proveedor_id, o.proveedor_id)
       LEFT JOIN orden_recepciones r ON r.id = (SELECT MAX(z.id) FROM orden_recepciones z WHERE z.orden_id = o.id)
       WHERE o.estado NOT IN ('cerrada', 'cancelada') AND ${f}
         AND ((r.id IS NULL AND o.estado = 'terminada' AND (o.ejecucion <> 'interna' OR o.cobertura_id IS NOT NULL))
           OR r.resultado <> 'todo')`,
    ),
    filas(
      `SELECT CASE x.que WHEN 'deja' THEN 'por_recoger' ELSE 'por_volver' END AS clase, p.id AS proveedor_id,
         p.nombre AS proveedor, x.antes_de AS fecha, '/ordenes/' || o.id AS ruta, x.concepto AS que
       FROM orden_materiales_proveedor x JOIN proveedores p ON p.id = x.proveedor_id ${DE}
       WHERE x.que IN ('deja', 'se_lleva') AND x.vuelto IS NULL AND ${f}`,
    ),
    filas(
      `SELECT 'reclamacion' AS clase, p.id AS proveedor_id, p.nombre AS proveedor, x.enviada AS fecha, ${ORDEN}
       FROM reclamaciones x JOIN coberturas cb ON cb.id = x.cobertura_id JOIN proveedores p ON p.id = cb.proveedor_id ${DE}
       WHERE x.estado = 'enviada' AND ${f}`,
    ),
    tiene(u, 'ordenes.planificar') || tiene(u, 'compras.aprobar') || tiene(u, 'costes.ver')
      ? filas(
          `SELECT 'oferta' AS clase, p.id AS proveedor_id, p.nombre AS proveedor, x.limite AS fecha, ${ORDEN}
           FROM ofertas x JOIN proveedores p ON p.id = x.proveedor_id ${DE}
           WHERE x.estado = 'pedida' AND o.estado NOT IN ('terminada', 'cerrada', 'cancelada') AND ${f}`,
        )
      : [],
    tiene(u, 'almacen.ver')
      ? filas(
          `SELECT 'por_volver' AS clase, p.id AS proveedor_id, p.nombre AS proveedor, x.prevista AS fecha,
             '/almacen/reparaciones' AS ruta, r.codigo || ' · ' || r.descripcion AS que
           FROM reparaciones_material x JOIN proveedores p ON p.id = x.proveedor_id
           JOIN repuestos r ON r.id = x.repuesto_id WHERE x.estado = 'reparando' AND x.organizacion_id = ?`,
          orgDe(u),
        )
      : [],
    tiene(u, 'almacen.gestionar') || tiene(u, 'compras.aprobar')
      ? filas(
          `SELECT 'oferta' AS clase, p.id AS proveedor_id, p.nombre AS proveedor, x.limite AS fecha,
             '/almacen/solicitudes/' || s.id AS ruta, 'Compra ' || s.id || ' · ' || s.motivo AS que
           FROM ofertas_material x JOIN proveedores p ON p.id = x.proveedor_id
           JOIN solicitudes_compra s ON s.id = x.solicitud_id
           WHERE x.estado = 'pedida' AND s.estado = 'aprobada' AND s.organizacion_id = ?`,
          orgDe(u),
        )
      : [],
    filas(
      `SELECT 'papel' AS clase, p.id AS proveedor_id, p.nombre AS proveedor, x.hasta AS fecha,
         '/proveedores/' || p.id AS ruta, t.nombre AS que
       FROM proveedor_papeles x JOIN papeles_tipos t ON t.id = x.tipo_id JOIN proveedores p ON p.id = x.proveedor_id
       WHERE x.organizacion_id = ?1 AND x.estado = 'vale' AND x.hasta BETWEEN ?2 AND ?3 AND t.activo = 1
         AND NOT EXISTS (SELECT 1 FROM proveedor_papeles y WHERE y.tipo_id = x.tipo_id AND y.proveedor_id = x.proveedor_id
           AND y.persona_id IS x.persona_id AND y.estado = 'vale' AND (y.hasta IS NULL OR y.hasta > x.hasta))`,
      ...[orgDe(u), sumarDias(hoy, -ADELANTO), pronto],
    ),
  ];
  const [contratos, ...listas] = await Promise.all([
    db
      .prepare(
        `SELECT x.id, x.titulo, x.estado, x.desde, x.hasta, x.renueva_meses, x.preaviso_dias, x.max_intervenciones,
           p.id AS proveedor_id, p.nombre AS proveedor
         FROM coberturas x JOIN proveedores p ON p.id = x.proveedor_id
         WHERE x.organizacion_id = ? AND x.estado = 'vigente' AND x.hasta IS NOT NULL`,
      )
      .bind(orgDe(u))
      .all<Vigencia & { id: number; titulo: string; proveedor_id: number; proveedor: string }>(),
    ...sql,
  ]);
  const vencen = contratos.results
    .filter((x) => (avisarDesde(x, hoy) ?? '9999') <= hoy)
    .map((x) => ({
      ...{ clase: 'contrato' as const, proveedor_id: x.proveedor_id, proveedor: x.proveedor },
      ...{ fecha: periodo(x, hoy).vence, ruta: `/contratos/${x.id}`, que: x.titulo },
    }));
  // De una reclamación, la fecha es cuándo se envió: no tiene plazo.
  const todo = [...listas.flat(), ...vencen].map((x): Pendiente => ({
    ...x,
    tarde: x.clase !== 'reclamacion' && !!x.fecha && x.fecha < hoy,
  }));
  return reply<'getExternosPendientes'>(
    c,
    todo.sort((a, b) => Number(b.tarde) - Number(a.tarde) || (a.fecha ?? '9999').localeCompare(b.fecha ?? '9999')),
  );
});
