-- Cómo ha ido siendo la lista de piezas de cada máquina. `desde` vacío: estaba así antes de empezar a guardarlas.
CREATE TABLE activo_listas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    numero INTEGER NOT NULL,
    desde TEXT,
    motivo TEXT NOT NULL,
    piezas TEXT NOT NULL CHECK (json_valid(piezas)),
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (activo_id, numero)
);
CREATE INDEX activo_listas_usuario ON activo_listas (usuario_id);
