-- Fichas de máquina empezadas y sin dar de alta. No cuentan como máquinas en ningún sitio hasta que se dan por buenas.
CREATE TABLE activo_borradores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL,
    datos TEXT NOT NULL,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    cambiado TEXT NOT NULL DEFAULT (datetime('now')),
    version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX activo_borradores_organizacion ON activo_borradores (organizacion_id);
CREATE INDEX activo_borradores_creado_por ON activo_borradores (creado_por);
