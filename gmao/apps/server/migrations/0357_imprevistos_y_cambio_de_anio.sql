-- Parte del presupuesto de un año que se guarda para imprevistos, lo que se va soltando de ella y lo que pasa de un año
-- al siguiente.
CREATE TABLE presupuesto_imprevistos (
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    anio INTEGER NOT NULL,
    importe REAL NOT NULL CHECK (importe >= 0),
    -- Quien lo suelta no puede ser quien lo pide.
    dos_personas INTEGER NOT NULL DEFAULT 0 CHECK (dos_personas IN (0, 1)),
    motivo TEXT NOT NULL,
    usuario_id INTEGER REFERENCES usuarios(id),
    cambiado TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (organizacion_id, anio)
);
CREATE INDEX presupuesto_imprevistos_usuario ON presupuesto_imprevistos (usuario_id);

CREATE TABLE presupuesto_liberaciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    anio INTEGER NOT NULL,
    -- NULL: para todo el taller.
    activo_id INTEGER REFERENCES activos(id) ON DELETE SET NULL,
    importe REAL NOT NULL CHECK (importe > 0),
    motivo TEXT NOT NULL,
    estado TEXT NOT NULL CHECK (estado IN ('pedida', 'vale', 'rechazada')),
    pedido_por INTEGER REFERENCES usuarios(id),
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    decidido_por INTEGER REFERENCES usuarios(id),
    decidido TEXT,
    respuesta TEXT NOT NULL DEFAULT ''
);
CREATE INDEX presupuesto_liberaciones_org ON presupuesto_liberaciones (organizacion_id, anio, estado);
CREATE INDEX presupuesto_liberaciones_activo ON presupuesto_liberaciones (activo_id);
CREATE INDEX presupuesto_liberaciones_pedido ON presupuesto_liberaciones (pedido_por);
CREATE INDEX presupuesto_liberaciones_decidido ON presupuesto_liberaciones (decidido_por);

CREATE TABLE presupuesto_arrastres (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    -- Del año que acaba al siguiente. Una sola vez.
    de_anio INTEGER NOT NULL,
    importe REAL NOT NULL CHECK (importe > 0),
    -- Lo que sobraba y lo encargado sin terminar ese día.
    sobraba REAL NOT NULL,
    encargado REAL NOT NULL,
    motivo TEXT NOT NULL,
    usuario_id INTEGER REFERENCES usuarios(id),
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX presupuesto_arrastres_unico ON presupuesto_arrastres (organizacion_id, de_anio);
CREATE INDEX presupuesto_arrastres_usuario ON presupuesto_arrastres (usuario_id);
