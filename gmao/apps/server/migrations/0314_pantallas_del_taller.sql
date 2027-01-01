-- Las pantallas colgadas en el taller. Se abren con un enlace propio, sin la cuenta de nadie, y solo enseñan lo elegido.
CREATE TABLE pantallas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL,
    -- [bloque], en orden.
    bloques TEXT NOT NULL,
    -- Solo las máquinas de este sitio y de lo que cuelga de él. Vacío: todas.
    ubicacion_id INTEGER REFERENCES ubicaciones(id) ON DELETE CASCADE,
    -- Del código del enlace solo se guarda su resumen: no se puede volver a ver, solo hacer otro.
    codigo_hash TEXT NOT NULL UNIQUE,
    encendida INTEGER NOT NULL DEFAULT 1,
    ultimo_uso TEXT,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX pantallas_organizacion ON pantallas (organizacion_id);
CREATE INDEX pantallas_ubicacion ON pantallas (ubicacion_id);
CREATE INDEX pantallas_creado_por ON pantallas (creado_por);
