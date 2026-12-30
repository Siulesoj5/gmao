-- Prioridad con criterios y plazos de atención. Ver docs/ingenieria/adr/0036-prioridad-y-plazos.md.

-- 1 es lo más grave o lo que menos puede esperar. Vacío: nadie lo ha evaluado, que no es lo mismo que «leve».
ALTER TABLE ordenes ADD COLUMN gravedad INTEGER CHECK (gravedad BETWEEN 1 AND 4);
ALTER TABLE ordenes ADD COLUMN urgencia INTEGER CHECK (urgencia BETWEEN 1 AND 4);
-- Quien avisa dice que hay peligro para alguien o para el medio ambiente.
ALTER TABLE ordenes ADD COLUMN riesgo INTEGER NOT NULL DEFAULT 0;

-- Cada cambio es una versión nueva. Vale la última de la organización o, si no tiene, la de la de arriba.
CREATE TABLE politicas_atencion (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    -- La prioridad de cada gravedad (filas) y urgencia (columnas): 16 cifras del 1 al 4.
    matriz TEXT NOT NULL CHECK (length(matriz) = 16),
    motivo TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creada TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX politicas_atencion_organizacion ON politicas_atencion (organizacion_id, id);

CREATE TABLE politica_plazos (
    politica_id INTEGER NOT NULL REFERENCES politicas_atencion(id) ON DELETE CASCADE,
    prioridad INTEGER NOT NULL CHECK (prioridad BETWEEN 1 AND 4),
    hito TEXT NOT NULL CHECK (hito IN ('revisar', 'empezar', 'resolver')),
    minutos INTEGER NOT NULL CHECK (minutos > 0),
    PRIMARY KEY (politica_id, prioridad, hito)
);

-- Los plazos de cada avería. Al cambiar la prioridad, el de antes se queda como `sustituido`.
CREATE TABLE orden_plazos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    politica_id INTEGER REFERENCES politicas_atencion(id) ON DELETE SET NULL,
    hito TEXT NOT NULL CHECK (hito IN ('revisar', 'empezar', 'resolver')),
    prioridad INTEGER NOT NULL,
    vence TEXT NOT NULL,
    sustituido TEXT
);
CREATE INDEX orden_plazos_orden ON orden_plazos (orden_id, sustituido);
CREATE INDEX orden_plazos_politica ON orden_plazos (politica_id);

CREATE TABLE orden_prioridades (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    de INTEGER NOT NULL,
    a INTEGER NOT NULL,
    motivo TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX orden_prioridades_orden ON orden_prioridades (orden_id, id);
