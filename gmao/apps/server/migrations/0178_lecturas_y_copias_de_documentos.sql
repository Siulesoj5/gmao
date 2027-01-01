-- Quién tiene que leer cada documento y qué copias en papel hay. Ver docs/ingenieria/adr/0116-lecturas-y-copias-de-documentos.md
CREATE TABLE documento_lecturas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    revision_id INTEGER NOT NULL REFERENCES documento_revisiones(id) ON DELETE CASCADE,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    antes_de TEXT,
    leido TEXT,
    -- Ya no hace falta que lo lea. Se queda la fila para no pedírselo otra vez con la siguiente revisión.
    quitada TEXT,
    pedida_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (revision_id, usuario_id)
);
CREATE INDEX documento_lecturas_usuario ON documento_lecturas (usuario_id);
CREATE INDEX documento_lecturas_pedida_por ON documento_lecturas (pedida_por);

-- Copias en papel entregadas: cuando la revisión deja de valer, hay que recogerlas.
CREATE TABLE documento_copias (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    revision_id INTEGER NOT NULL REFERENCES documento_revisiones(id) ON DELETE CASCADE,
    numero INTEGER NOT NULL,
    donde TEXT NOT NULL,
    recogida TEXT,
    recogida_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX documento_copias_revision ON documento_copias (revision_id);
CREATE INDEX documento_copias_recogida_por ON documento_copias (recogida_por);
CREATE INDEX documento_copias_creado_por ON documento_copias (creado_por);
