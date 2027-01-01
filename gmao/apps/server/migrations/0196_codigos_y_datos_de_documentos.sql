-- Códigos que se ponen solos y datos propios de la ficha. Ver docs/ingenieria/adr/0134-codigos-y-datos-de-documentos.md.
-- Cómo son los códigos de cada tipo de documento.
CREATE TABLE documento_codigos (
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    tipo TEXT NOT NULL,
    prefijo TEXT NOT NULL,
    con_anio INTEGER NOT NULL DEFAULT 0,
    cifras INTEGER NOT NULL DEFAULT 3 CHECK (cifras BETWEEN 2 AND 5),
    PRIMARY KEY (organizacion_id, tipo)
);

-- Los datos que cada organización quiere apuntar de sus documentos. Sin tipo, para todos.
CREATE TABLE documento_campos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL,
    clase TEXT NOT NULL CHECK (clase IN ('texto', 'numero', 'fecha', 'lista', 'si_no', 'documento')),
    opciones TEXT NOT NULL DEFAULT '[]',
    tipo TEXT,
    -- Cuándo no puede faltar.
    cuando TEXT NOT NULL DEFAULT 'nunca' CHECK (cuando IN ('nunca', 'ficha', 'aprobar')),
    version INTEGER NOT NULL DEFAULT 1,
    retirado TEXT
);
CREATE UNIQUE INDEX documento_campos_nombre ON documento_campos (organizacion_id, nombre COLLATE NOCASE, COALESCE(tipo, ''))
    WHERE retirado IS NULL;

CREATE TABLE documento_datos (
    documento_id INTEGER NOT NULL REFERENCES documentos(id) ON DELETE CASCADE,
    campo_id INTEGER NOT NULL REFERENCES documento_campos(id) ON DELETE CASCADE,
    valor TEXT NOT NULL DEFAULT '',
    otro_id INTEGER REFERENCES documentos(id) ON DELETE CASCADE,
    -- Con qué versión del dato se rellenó: las opciones pueden haber cambiado después.
    campo_version INTEGER NOT NULL,
    PRIMARY KEY (documento_id, campo_id)
);
CREATE INDEX documento_datos_campo ON documento_datos (campo_id);
CREATE INDEX documento_datos_otro ON documento_datos (otro_id);
