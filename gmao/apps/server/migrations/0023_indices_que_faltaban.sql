-- Índices de las relaciones que se consultan fila a fila. Sin ellos, cada fila de una lista (cada pedido, cada
-- repuesto, cada proveedor…) recorría entera la otra tabla, y D1 cobra por fila leída: con los datos de prueba, abrir
-- la lista de pedidos leía 230.000 filas y la de repuestos 137.000, de un cupo gratis de 5 millones al día.
-- Las pruebas lo vigilan: tests/server/support/lecturas.ts y tests/server/unit/indices.test.ts.
-- Las migraciones nunca se cambian una vez publicadas: se añade otra.
CREATE INDEX IF NOT EXISTS pedido_lineas_pedido ON pedido_lineas (pedido_id);
CREATE INDEX IF NOT EXISTS pedido_lineas_repuesto ON pedido_lineas (repuesto_id);
CREATE INDEX IF NOT EXISTS pedidos_proveedor ON pedidos (proveedor_id);
CREATE INDEX IF NOT EXISTS orden_reservas_repuesto ON orden_reservas (repuesto_id);
CREATE INDEX IF NOT EXISTS ordenes_historial_orden ON ordenes_historial (orden_id);
CREATE INDEX IF NOT EXISTS ordenes_punto ON ordenes (punto_id, estado);
CREATE INDEX IF NOT EXISTS ordenes_proveedor ON ordenes (proveedor_id);
CREATE INDEX IF NOT EXISTS ordenes_especialidad ON ordenes (especialidad);
CREATE INDEX IF NOT EXISTS movimientos_pedido ON movimientos (pedido_id);
CREATE INDEX IF NOT EXISTS repuestos_proveedor ON repuestos (proveedor_id);
CREATE INDEX IF NOT EXISTS repuestos_activos_activo ON repuestos_activos (activo_id);
CREATE INDEX IF NOT EXISTS planes_activo ON planes (activo_id);
CREATE INDEX IF NOT EXISTS planes_proveedor ON planes (proveedor_id);
CREATE INDEX IF NOT EXISTS analisis_activo ON analisis (activo_id);
CREATE INDEX IF NOT EXISTS analisis_ordenes_orden ON analisis_ordenes (orden_id);
CREATE INDEX IF NOT EXISTS acciones_analisis ON acciones (analisis_id);
CREATE INDEX IF NOT EXISTS sugerencias_orden ON sugerencias (orden_id);
CREATE INDEX IF NOT EXISTS sugerencias_activo ON sugerencias (activo_id);
CREATE INDEX IF NOT EXISTS repuestos_familia ON repuestos (familia);
