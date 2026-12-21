-- Índice de las órdenes por plan. La lista de planes preventivos y la tarea de cada hora que genera sus órdenes
-- buscan, para cada plan, su última orden y si tiene alguna abierta. Sin este índice cada búsqueda recorría la
-- tabla de órdenes entera, una vez por plan, y agotaba el cupo diario de lecturas de D1.
CREATE INDEX IF NOT EXISTS ordenes_plan ON ordenes (plan_id, estado);
