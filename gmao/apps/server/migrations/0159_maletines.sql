-- Maletines: herramientas, aparatos y material que van juntos. Ver docs/ingenieria/adr/0095-maletines.md.
CREATE TABLE maletines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    nombre TEXT NOT NULL,
    donde TEXT NOT NULL DEFAULT '',
    -- Quién lo lleva.
    persona_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    cada_meses INTEGER NOT NULL DEFAULT 6 CHECK (cada_meses BETWEEN 1 AND 60),
    -- Los que ya no se usan se quedan, con sus revisiones.
    retirado TEXT,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX maletines_org ON maletines (organizacion_id);
CREATE INDEX maletines_persona ON maletines (persona_id);

-- Lo que tiene que llevar.
CREATE TABLE maletin_lineas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    maletin_id INTEGER NOT NULL REFERENCES maletines(id) ON DELETE CASCADE,
    repuesto_id INTEGER REFERENCES repuestos(id),
    instrumento_id INTEGER REFERENCES instrumentos(id),
    cantidad REAL NOT NULL CHECK (cantidad > 0),
    CHECK ((repuesto_id IS NULL) <> (instrumento_id IS NULL))
);
CREATE INDEX maletin_lineas_maletin ON maletin_lineas (maletin_id);
CREATE INDEX maletin_lineas_repuesto ON maletin_lineas (repuesto_id);
CREATE INDEX maletin_lineas_instrumento ON maletin_lineas (instrumento_id);

-- Lo que lleva ahora. Lo del almacén ha salido de sus existencias; un aparato solo está en un maletín.
CREATE TABLE maletin_contenido (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    maletin_id INTEGER NOT NULL REFERENCES maletines(id) ON DELETE CASCADE,
    repuesto_id INTEGER REFERENCES repuestos(id),
    instrumento_id INTEGER UNIQUE REFERENCES instrumentos(id),
    lote_id INTEGER REFERENCES lotes(id),
    cantidad REAL NOT NULL CHECK (cantidad > 0),
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    CHECK ((repuesto_id IS NULL) <> (instrumento_id IS NULL))
);
CREATE INDEX maletin_contenido_maletin ON maletin_contenido (maletin_id);
CREATE INDEX maletin_contenido_repuesto ON maletin_contenido (repuesto_id);
CREATE INDEX maletin_contenido_lote ON maletin_contenido (lote_id);

-- Cada vez que alguien lo abre y cuenta. No se cambia ni se borra.
CREATE TABLE maletin_revisiones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    maletin_id INTEGER NOT NULL REFERENCES maletines(id) ON DELETE CASCADE,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    -- Lo que no estaba al contarlo, y lo que falta para completarlo.
    no_estaba TEXT NOT NULL DEFAULT '',
    falta TEXT NOT NULL DEFAULT '',
    nota TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX maletin_revisiones_maletin ON maletin_revisiones (maletin_id);
CREATE INDEX maletin_revisiones_usuario ON maletin_revisiones (usuario_id);
