-- Lo que queda pendiente al dar por buena una orden: qué, quién y para cuándo.
-- Ver docs/ingenieria/adr/0140-cerrar-con-algo-pendiente.md.
CREATE TABLE orden_condiciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    que TEXT NOT NULL,
    responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    limite TEXT NOT NULL,
    creada_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creada TEXT NOT NULL DEFAULT (datetime('now')),
    -- Cuándo se hizo, quién lo dijo y cómo.
    hecha TEXT,
    hecha_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    como TEXT NOT NULL DEFAULT ''
);
CREATE INDEX orden_condiciones_orden ON orden_condiciones (orden_id);
CREATE INDEX orden_condiciones_responsable ON orden_condiciones (responsable_id, hecha);
CREATE INDEX orden_condiciones_limite ON orden_condiciones (limite) WHERE hecha IS NULL;
CREATE INDEX orden_condiciones_creada_por ON orden_condiciones (creada_por);
CREATE INDEX orden_condiciones_hecha_por ON orden_condiciones (hecha_por);
