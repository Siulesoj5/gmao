-- Cuál alimenta a cuál, cuál depende de otra, cuál controla y cuáles se sustituyen.
-- Ver docs/ingenieria/adr/0138-enlaces-entre-maquinas.md.
CREATE TABLE activo_enlaces (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activo_id INTEGER NOT NULL REFERENCES activos(id),
    tipo TEXT NOT NULL CHECK (tipo IN ('alimenta', 'depende', 'controla', 'sustituye')),
    otro_id INTEGER NOT NULL REFERENCES activos(id),
    nota TEXT NOT NULL DEFAULT '',
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    -- Un enlace que deja de valer no se borra.
    quitado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    quitado TEXT,
    -- Dos que se sustituyen se apuntan una sola vez, primero la de número menor.
    CHECK (activo_id <> otro_id AND (tipo <> 'sustituye' OR activo_id < otro_id))
);
CREATE UNIQUE INDEX activo_enlaces_uno ON activo_enlaces (activo_id, tipo, otro_id) WHERE quitado IS NULL;
CREATE INDEX activo_enlaces_activo ON activo_enlaces (activo_id);
CREATE INDEX activo_enlaces_otro ON activo_enlaces (otro_id);
CREATE INDEX activo_enlaces_creado_por ON activo_enlaces (creado_por);
CREATE INDEX activo_enlaces_quitado_por ON activo_enlaces (quitado_por);
