import { COLUMNA_HORAS_DIA, COLUMNAS_VENCIMIENTO } from '../domain/vencimiento.ts';

/** Lo que se lee de cada plan. */
export const COLUMNAS = `p.id, p.activo_id, a.codigo AS activo_codigo, a.nombre AS activo_nombre, p.titulo, p.instrucciones,
  p.especialidad, ${COLUMNAS_VENCIMIENTO}, p.origen, p.evita, p.emision, p.posicion_id, po.codigo || ' · ' || po.nombre AS posicion,
  EXISTS (SELECT 1 FROM plan_sustituciones ps WHERE ps.plan_id = p.id AND ps.decision = '') AS por_revisar, p.activo, a.horas_uso,
  (SELECT k.cada FROM plan_contadores k WHERE k.plan_id = p.id) AS cada_contador,
  (SELECT ct.unidad FROM plan_contadores k JOIN contadores ct ON ct.id = k.contador_id WHERE k.plan_id = p.id) AS unidad_contador,
  p.version, EXISTS (SELECT 1 FROM plan_versiones v WHERE v.plan_id = p.id AND v.estado = 'pendiente') AS por_aprobar,
  p.plantilla_id, a.modelo_id, (SELECT m.fabricante || ' ' || m.nombre FROM modelos_maquina m WHERE m.id = a.modelo_id) AS modelo,
  p.gama_id, g.nombre AS gama, g.horas_estimadas, p.tipo_inspeccion, ti.nombre AS tipo_inspeccion_nombre,
  ti.normativa, p.proveedor_id, pr.nombre AS proveedor, p.coste_servicio,
  (SELECT o.resultado_inspeccion FROM ordenes o WHERE o.plan_id = p.id AND o.estado IN ('terminada', 'cerrada')
    ORDER BY o.fin DESC LIMIT 1) AS ultimo_resultado,
  (SELECT o.id FROM ordenes o WHERE o.plan_id = p.id AND o.estado NOT IN ('cerrada', 'cancelada')
    ORDER BY o.id DESC LIMIT 1) AS orden_abierta,
  (SELECT group_concat(substr(o.fin, 1, 10)) FROM ordenes o WHERE o.plan_id = p.id
    AND o.estado IN ('terminada', 'cerrada') AND o.fin >= date('now', '-13 months')) AS hechas,
  ${COLUMNA_HORAS_DIA}`;
export const DESDE = `planes p JOIN activos a ON a.id = p.activo_id LEFT JOIN gamas g ON g.id = p.gama_id
  LEFT JOIN tipos_inspeccion ti ON ti.codigo = p.tipo_inspeccion LEFT JOIN proveedores pr ON pr.id = p.proveedor_id
  LEFT JOIN posiciones po ON po.id = p.posicion_id`;
