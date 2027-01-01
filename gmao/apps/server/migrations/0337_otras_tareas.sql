-- En qué se va el tiempo cuando no es una orden.
CREATE TABLE tipos_actividad (
    codigo TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    activo INTEGER NOT NULL DEFAULT 1
);
INSERT INTO tipos_actividad (codigo, nombre) VALUES
    ('REU', 'Reunión'),
    ('ORD', 'Orden y limpieza'),
    ('OFI', 'Papeleo y oficina'),
    ('VIA', 'Viaje o recado'),
    ('OTR', 'Otra');

-- Una fila por persona y día. Las que se apuntan a la vez, varias personas o varias semanas, llevan la misma `serie`.
CREATE TABLE actividades (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    tipo TEXT NOT NULL REFERENCES tipos_actividad(codigo) ON UPDATE CASCADE,
    nombre TEXT NOT NULL,
    dia TEXT NOT NULL,
    horas REAL NOT NULL CHECK (horas > 0 AND horas <= 24),
    serie TEXT NOT NULL,
    creado_por_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX actividades_usuario ON actividades (usuario_id, dia);
CREATE INDEX actividades_organizacion ON actividades (organizacion_id, dia);
CREATE INDEX actividades_serie ON actividades (serie, dia);
CREATE INDEX actividades_tipo ON actividades (tipo);
CREATE INDEX actividades_creado_por ON actividades (creado_por_id);
