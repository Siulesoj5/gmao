-- Quién no está unos días y quién le sustituye. Ver docs/ingenieria/adr/0057-ausencias-y-suplentes.md.
-- No se guarda por qué falta nadie: no hace falta para repartir el trabajo y puede ser un dato de salud.
CREATE TABLE ausencias (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    desde TEXT NOT NULL,
    hasta TEXT NOT NULL CHECK (hasta >= desde),
    suplente_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL CHECK (suplente_id <> usuario_id),
    creado_por_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX ausencias_usuario ON ausencias (usuario_id, hasta);
CREATE INDEX ausencias_organizacion ON ausencias (organizacion_id, hasta);
CREATE INDEX ausencias_suplente ON ausencias (suplente_id);
CREATE INDEX ausencias_creado_por ON ausencias (creado_por_id);
