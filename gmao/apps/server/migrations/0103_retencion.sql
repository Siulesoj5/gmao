-- Retención de datos por organización y categoría, y bloqueos que impiden eliminar mientras dure una investigación.
-- Ver docs/ingenieria/adr/0060-retencion-y-bloqueos.md.
CREATE TABLE politicas_retencion (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones (id),
    categoria TEXT NOT NULL,
    -- Cuántos días se conservan como mínimo después de cerrar la organización.
    dias INTEGER NOT NULL CHECK (dias > 0),
    -- Por qué: la obligación, el contrato o la decisión interna que lo pide.
    base TEXT NOT NULL,
    cambiada TEXT NOT NULL,
    cambiada_por INTEGER REFERENCES usuarios (id),
    UNIQUE (organizacion_id, categoria)
);

CREATE TABLE bloqueos_retencion (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones (id),
    -- Sin categoría, bloquea todo lo de la organización.
    categoria TEXT,
    motivo TEXT NOT NULL,
    expediente TEXT NOT NULL DEFAULT '',
    puesto TEXT NOT NULL,
    puesto_por INTEGER REFERENCES usuarios (id),
    levantado TEXT,
    levantado_por INTEGER REFERENCES usuarios (id),
    motivo_levantar TEXT
);
CREATE INDEX bloqueos_retencion_org ON bloqueos_retencion (organizacion_id, levantado);
