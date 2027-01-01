-- Qué papeles tienen que tener en regla los proveedores y su gente para venir. Ver docs/ingenieria/adr/0104-papeles-de-proveedores.md.

-- Lo que pide cada organización.
CREATE TABLE papeles_tipos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL,
    de TEXT NOT NULL CHECK (de IN ('empresa', 'persona')),
    -- Sin él no se confirma una visita.
    obligatorio INTEGER NOT NULL DEFAULT 1 CHECK (obligatorio IN (0, 1)),
    activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX papeles_tipos_nombre ON papeles_tipos (organizacion_id, de, nombre COLLATE NOCASE);

-- Quién puede venir de cada proveedor. Solo el nombre y a qué viene: ni documento de identidad ni datos de salud.
CREATE TABLE proveedor_personas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    proveedor_id INTEGER NOT NULL REFERENCES proveedores(id),
    nombre TEXT NOT NULL,
    cometido TEXT NOT NULL DEFAULT '',
    autorizada INTEGER NOT NULL DEFAULT 1 CHECK (autorizada IN (0, 1)),
    -- Por qué se le ha quitado o devuelto el permiso.
    motivo TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE INDEX proveedor_personas_organizacion ON proveedor_personas (organizacion_id, proveedor_id);
CREATE INDEX proveedor_personas_proveedor ON proveedor_personas (proveedor_id);
CREATE INDEX proveedor_personas_creado_por ON proveedor_personas (creado_por);

CREATE TABLE proveedor_papeles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    proveedor_id INTEGER NOT NULL REFERENCES proveedores(id),
    -- Sin persona, es de la empresa.
    persona_id INTEGER REFERENCES proveedor_personas(id) ON DELETE CASCADE,
    tipo_id INTEGER NOT NULL REFERENCES papeles_tipos(id) ON DELETE CASCADE,
    emisor TEXT NOT NULL DEFAULT '',
    -- Su número o dónde está guardado.
    referencia TEXT NOT NULL DEFAULT '',
    hasta TEXT,
    estado TEXT NOT NULL DEFAULT 'por_revisar' CHECK (estado IN ('por_revisar', 'vale', 'no_vale')),
    motivo TEXT NOT NULL DEFAULT '',
    revisado TEXT,
    revisado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE INDEX proveedor_papeles_tipo ON proveedor_papeles (tipo_id, proveedor_id, persona_id);
CREATE INDEX proveedor_papeles_proveedor ON proveedor_papeles (proveedor_id, organizacion_id);
CREATE INDEX proveedor_papeles_persona ON proveedor_papeles (persona_id);
CREATE INDEX proveedor_papeles_organizacion ON proveedor_papeles (organizacion_id, hasta);
CREATE INDEX proveedor_papeles_revisado_por ON proveedor_papeles (revisado_por);
CREATE INDEX proveedor_papeles_creado_por ON proveedor_papeles (creado_por);

-- Quién viene a cada visita.
CREATE TABLE visita_personas (
    visita_id INTEGER NOT NULL REFERENCES visitas_proveedor(id) ON DELETE CASCADE,
    persona_id INTEGER NOT NULL REFERENCES proveedor_personas(id) ON DELETE CASCADE,
    PRIMARY KEY (visita_id, persona_id)
);
CREATE INDEX visita_personas_persona ON visita_personas (persona_id);
