-- Una revisión grande que ya incluye otras más pequeñas de la misma máquina.
-- Ver docs/ingenieria/adr/0141-revisiones-que-cubren-otras.md.
CREATE TABLE plan_cubre (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    -- La grande y la pequeña.
    plan_id INTEGER NOT NULL REFERENCES planes(id) ON DELETE CASCADE,
    cubierto_id INTEGER NOT NULL REFERENCES planes(id) ON DELETE CASCADE,
    motivo TEXT NOT NULL,
    -- Cómo eran los dos planes al decirlo: si cambia alguno, deja de valer hasta que se repase.
    version INTEGER NOT NULL,
    cubierto_version INTEGER NOT NULL,
    pedida_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    pedida TEXT NOT NULL DEFAULT (datetime('now')),
    aprobada_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    aprobada TEXT,
    UNIQUE (plan_id, cubierto_id)
);
CREATE INDEX plan_cubre_cubierto ON plan_cubre (cubierto_id);
CREATE INDEX plan_cubre_pedida_por ON plan_cubre (pedida_por);
CREATE INDEX plan_cubre_aprobada_por ON plan_cubre (aprobada_por);

-- Las veces que un plan se dio por hecho con la orden de otro.
CREATE TABLE plan_cumplidos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plan_id INTEGER NOT NULL REFERENCES planes(id) ON DELETE CASCADE,
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    fecha TEXT NOT NULL,
    UNIQUE (plan_id, orden_id)
);
CREATE INDEX plan_cumplidos_orden ON plan_cumplidos (orden_id);
