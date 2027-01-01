-- Los demás códigos con los que se reconoce un repuesto: el de barras del envase, el del proveedor o el que tenía antes.
-- `normal` es el código en mayúsculas y sin espacios. Un código es de un solo repuesto.
CREATE TABLE repuesto_codigos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repuesto_id INTEGER NOT NULL REFERENCES repuestos(id) ON DELETE CASCADE,
    codigo TEXT NOT NULL,
    normal TEXT NOT NULL UNIQUE,
    tipo TEXT NOT NULL CHECK (tipo IN ('barras', 'proveedor', 'antiguo', 'radio', 'otro')),
    nota TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id),
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX repuesto_codigos_repuesto ON repuesto_codigos (repuesto_id);
CREATE INDEX repuesto_codigos_usuario ON repuesto_codigos (usuario_id);
