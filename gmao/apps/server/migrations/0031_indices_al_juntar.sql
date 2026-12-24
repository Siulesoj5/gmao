-- Más índices del mismo tipo que los de la 0023: buscar por estas columnas recorría la tabla entera, una vez por cada
-- fila de otra, y D1 cobra por fila leída. Faltaban en las tablas de las migraciones 0012 a 0026.
-- Las migraciones nunca se cambian una vez publicadas: se añade otra.
CREATE INDEX IF NOT EXISTS ordenes_tipo_reparacion ON ordenes (tipo_reparacion);
CREATE INDEX IF NOT EXISTS componentes_orden_montaje ON componentes (orden_montaje_id);
CREATE INDEX IF NOT EXISTS componentes_orden_desmontaje ON componentes (orden_desmontaje_id);
CREATE INDEX IF NOT EXISTS modelo_repuestos_repuesto ON modelo_repuestos (repuesto_id);
CREATE INDEX IF NOT EXISTS modelo_planes_especialidad ON modelo_planes (especialidad);
CREATE INDEX IF NOT EXISTS gamas_especialidad ON gamas (especialidad);
CREATE INDEX IF NOT EXISTS invitaciones_tipologia ON invitaciones (tipologia);
CREATE INDEX IF NOT EXISTS administradores_organizacion ON administradores (organizacion_id);
CREATE INDEX IF NOT EXISTS accesos_soporte_organizacion ON accesos_soporte (organizacion_id);
CREATE INDEX IF NOT EXISTS habilitaciones_maquina_activo ON habilitaciones_maquina (activo_id);
