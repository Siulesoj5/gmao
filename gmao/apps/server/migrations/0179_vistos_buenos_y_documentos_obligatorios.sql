-- Los códigos que tuvo antes un documento, separados por espacios: se sigue encontrando por ellos.
ALTER TABLE documentos ADD COLUMN codigos_antes TEXT NOT NULL DEFAULT '';

-- Quién tiene que dar su visto bueno antes de que se apruebe una revisión. Si se devuelve, las filas se borran y queda
-- el historial; la siguiente vez que se envía se piden otra vez.
CREATE TABLE documento_vistos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    revision_id INTEGER NOT NULL REFERENCES documento_revisiones(id) ON DELETE CASCADE,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    -- Todos con el mismo número: a la vez. Con números distintos: cada uno cuando ha acabado el anterior.
    orden INTEGER NOT NULL DEFAULT 1,
    dado TEXT,
    UNIQUE (revision_id, usuario_id)
);
CREATE INDEX documento_vistos_usuario ON documento_vistos (usuario_id);

-- Qué tipo de documento no puede faltar y en qué máquinas.
CREATE TABLE documento_exigencias (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    tipo TEXT NOT NULL,
    -- Sin clase: en todas las máquinas.
    clase_id INTEGER REFERENCES tax_clases(id) ON DELETE CASCADE,
    solo_criticas INTEGER NOT NULL DEFAULT 0,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX documento_exigencias_una
    ON documento_exigencias (organizacion_id, tipo, COALESCE(clase_id, 0), solo_criticas);
CREATE INDEX documento_exigencias_clase ON documento_exigencias (clase_id);
CREATE INDEX documento_exigencias_creado_por ON documento_exigencias (creado_por);
