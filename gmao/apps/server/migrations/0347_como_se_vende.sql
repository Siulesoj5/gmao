-- En qué vende cada proveedor un repuesto (caja, rollo, bidón…). Cuántas unidades trae es su lote. Vacío: suelto.
ALTER TABLE repuesto_proveedores ADD COLUMN envase TEXT NOT NULL DEFAULT '';
-- Lo que se pidió, como estaba al enviarlo. Vacío: suelto.
ALTER TABLE pedido_lineas ADD COLUMN envase TEXT NOT NULL DEFAULT '';
ALTER TABLE pedido_lineas ADD COLUMN por_envase REAL CHECK (por_envase IS NULL OR por_envase > 0);
