-- Por qué no siguió un aviso, a quién se pasó y si lo arreglado funciona. Ver docs/ingenieria/adr/0088-respuesta-a-los-avisos.md.
CREATE TABLE orden_rechazos (
    orden_id INTEGER PRIMARY KEY REFERENCES ordenes(id) ON DELETE CASCADE,
    motivo TEXT NOT NULL CHECK (motivo IN ('no_es_averia', 'falsa_alarma', 'aclarado', 'no_se_hace', 'error', 'otra_area')),
    -- A quién se le pasa, cuando no es cosa de mantenimiento, y cuándo dijo que lo llevaba.
    area TEXT NOT NULL DEFAULT '',
    persona_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    recibido TEXT,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX orden_rechazos_persona ON orden_rechazos (persona_id);

-- Lo que dice quien avisó cuando le dicen que está arreglado.
CREATE TABLE orden_comprobaciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    funciona INTEGER NOT NULL CHECK (funciona IN (0, 1)),
    texto TEXT NOT NULL DEFAULT '',
    -- 0: era de antes de volver a arreglarla.
    vale INTEGER NOT NULL DEFAULT 1 CHECK (vale IN (0, 1)),
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX orden_comprobaciones_orden ON orden_comprobaciones (orden_id);
CREATE INDEX orden_comprobaciones_usuario ON orden_comprobaciones (usuario_id);
