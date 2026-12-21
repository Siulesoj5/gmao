-- Activos: las máquinas e instalaciones del taller, con su clase de la taxonomía.

-- criticidad: A (crítica) | B | C (poco crítica)
-- estado: servicio | parada | baja
CREATE TABLE activos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT NOT NULL UNIQUE COLLATE NOCASE,
    nombre TEXT NOT NULL,
    clase_id INTEGER REFERENCES tax_clases(id),
    fabricante TEXT NOT NULL DEFAULT '',
    modelo TEXT NOT NULL DEFAULT '',
    anio INTEGER,
    ubicacion TEXT NOT NULL DEFAULT '',
    criticidad TEXT NOT NULL DEFAULT 'B',
    estado TEXT NOT NULL DEFAULT 'servicio',
    horas_uso REAL NOT NULL DEFAULT 0,
    notas TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Registro de uso: horas de funcionamiento y, si se sabe, la práctica o el trabajo hecho.
-- Es la base para contar la vida consumida de cada componente.
CREATE TABLE usos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    fecha TEXT NOT NULL,
    horas REAL NOT NULL,
    trabajo TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX usos_activo ON usos (activo_id, fecha);
