-- Hasta cuándo se tiene una máquina que no es de la empresa, y quién tiene que mantenerla.
ALTER TABLE activos ADD COLUMN titularidad_hasta TEXT;
ALTER TABLE activos ADD COLUMN titularidad_notas TEXT NOT NULL DEFAULT '';

-- La foto principal, qué no se sabe o no hace falta en la ficha, y cuándo se revisó.
CREATE TABLE activo_fichas (
    activo_id INTEGER PRIMARY KEY REFERENCES activos(id) ON DELETE CASCADE,
    foto_id INTEGER REFERENCES adjuntos(id) ON DELETE SET NULL,
    sin_dato TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(sin_dato)),
    revisada TEXT,
    revisada_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE INDEX activo_fichas_foto ON activo_fichas (foto_id);
CREATE INDEX activo_fichas_revisada_por ON activo_fichas (revisada_por);
