-- Qué se hace con cada paso que ha salido mal: se ha arreglado en el momento, sale otra orden o se deja así diciendo por qué.
ALTER TABLE orden_tareas ADD COLUMN queda TEXT NOT NULL DEFAULT '' CHECK (queda IN ('', 'arreglado', 'orden', 'asi'));
ALTER TABLE orden_tareas ADD COLUMN queda_nota TEXT NOT NULL DEFAULT '';
ALTER TABLE orden_tareas ADD COLUMN queda_orden_id INTEGER REFERENCES ordenes(id) ON DELETE SET NULL;
ALTER TABLE orden_tareas ADD COLUMN queda_usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE orden_tareas ADD COLUMN queda_decidido TEXT;
CREATE INDEX orden_tareas_queda_orden ON orden_tareas (queda_orden_id);
