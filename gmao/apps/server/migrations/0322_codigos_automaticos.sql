-- Cómo se hace el código de lo que se da de alta sin escribirlo. Sin fila, hay que escribirlo.
CREATE TABLE codigos_automaticos (
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    clase TEXT NOT NULL CHECK (clase IN ('activo', 'repuesto', 'proveedor')),
    prefijo TEXT NOT NULL,
    con_anio INTEGER NOT NULL DEFAULT 0 CHECK (con_anio IN (0, 1)),
    cifras INTEGER NOT NULL DEFAULT 4 CHECK (cifras BETWEEN 1 AND 6),
    -- Por dónde va: el último número dado y de qué serie. Un número dado no se vuelve a dar.
    serie TEXT NOT NULL DEFAULT '',
    ultimo INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (organizacion_id, clase)
);
