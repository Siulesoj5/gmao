-- ¿Sale mejor seguir con una máquina o cambiarla? Los números que se suponen, y lo que se decidió. Euros de hoy.
CREATE TABLE maquina_comparaciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    interes REAL NOT NULL CHECK (interes BETWEEN 0 AND 50),
    seguir_arreglo REAL NOT NULL CHECK (seguir_arreglo >= 0),
    seguir_venta REAL NOT NULL CHECK (seguir_venta >= 0),
    seguir_anual REAL NOT NULL CHECK (seguir_anual >= 0),
    seguir_sube REAL NOT NULL CHECK (seguir_sube BETWEEN 0 AND 100),
    seguir_anios INTEGER NOT NULL CHECK (seguir_anios BETWEEN 1 AND 50),
    cambiar_precio REAL NOT NULL CHECK (cambiar_precio >= 0),
    cambiar_anual REAL NOT NULL CHECK (cambiar_anual >= 0),
    cambiar_anios INTEGER NOT NULL CHECK (cambiar_anios BETWEEN 1 AND 50),
    cambiar_final REAL NOT NULL CHECK (cambiar_final >= 0),
    notas TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    decision TEXT CHECK (decision IN ('seguir', 'cambiar')),
    decision_motivo TEXT NOT NULL DEFAULT '',
    decidido TEXT,
    decidido_por_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    CHECK ((decision IS NULL) = (decidido IS NULL))
);
CREATE INDEX maquina_comparaciones_activo ON maquina_comparaciones (activo_id);
CREATE INDEX maquina_comparaciones_usuario ON maquina_comparaciones (usuario_id);
CREATE INDEX maquina_comparaciones_decidido_por ON maquina_comparaciones (decidido_por_id);
