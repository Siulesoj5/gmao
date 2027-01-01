-- Lo que se deja de ganar mientras una máquina está parada. Es una estimación y no se suma al coste de mantenimiento.
-- Ver docs/ingenieria/adr/0124-coste-de-las-paradas.md.
CREATE TABLE parada_tarifas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    -- Lo que se pierde en una hora. Con margen, es margen_unidad × unidades_hora.
    euros_hora REAL NOT NULL CHECK (euros_hora >= 0),
    margen_unidad REAL CHECK (margen_unidad >= 0),
    unidades_hora REAL CHECK (unidades_hora >= 0),
    desde TEXT NOT NULL,
    -- De dónde sale la cifra.
    motivo TEXT NOT NULL,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    -- Hasta que se aprueba no se usa.
    aprobada TEXT,
    aprobada_por_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    CHECK ((margen_unidad IS NULL) = (unidades_hora IS NULL))
);
CREATE INDEX parada_tarifas_activo ON parada_tarifas (activo_id, desde);
CREATE INDEX parada_tarifas_usuario ON parada_tarifas (usuario_id);
CREATE INDEX parada_tarifas_aprobada_por ON parada_tarifas (aprobada_por_id);

-- Horas de una parada cuya producción se recuperó después: esas no se pierden.
CREATE TABLE parada_recuperadas (
    orden_id INTEGER PRIMARY KEY REFERENCES ordenes(id) ON DELETE CASCADE,
    horas REAL NOT NULL CHECK (horas >= 0),
    motivo TEXT NOT NULL,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX parada_recuperadas_usuario ON parada_recuperadas (usuario_id);
