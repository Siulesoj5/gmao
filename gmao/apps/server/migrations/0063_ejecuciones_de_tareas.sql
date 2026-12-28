-- Tareas automáticas: qué se ejecutó, cuándo y cómo acabó. Ver docs/ingenieria/adr/0023-registro-de-tareas-automaticas.md.

-- `ocurrencia`: la hora a la que tocaba («2026-12-28T08») o «manual:…». Con la clave, cada hora se hace una sola vez.
-- Las filas se borran pasados 30 días.
CREATE TABLE tareas_ejecuciones (
    tarea TEXT NOT NULL,
    ocurrencia TEXT NOT NULL,
    estado TEXT NOT NULL DEFAULT 'en_curso' CHECK (estado IN ('en_curso', 'bien', 'error')),
    intentos INTEGER NOT NULL DEFAULT 1,
    inicio TEXT NOT NULL DEFAULT (datetime('now')),
    fin TEXT,
    duracion_ms INTEGER,
    hechas INTEGER,
    error TEXT NOT NULL DEFAULT '',
    pedida_por INTEGER REFERENCES usuarios(id),
    PRIMARY KEY (tarea, ocurrencia)
) WITHOUT ROWID;
CREATE INDEX tareas_ejecuciones_inicio ON tareas_ejecuciones (tarea, inicio);
