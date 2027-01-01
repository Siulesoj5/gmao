-- Los datos que cada organización quiere apuntar en sus no conformidades. Sin tipo, en todas.
CREATE TABLE calidad_campos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL,
    clase TEXT NOT NULL CHECK (clase IN ('texto', 'numero', 'fecha', 'lista', 'si_no')),
    opciones TEXT NOT NULL DEFAULT '[]',
    tipo_id INTEGER REFERENCES calidad_tipos(id) ON DELETE CASCADE,
    -- Cuándo no puede faltar.
    cuando TEXT NOT NULL DEFAULT 'nunca' CHECK (cuando IN ('nunca', 'apuntar', 'cerrar')),
    version INTEGER NOT NULL DEFAULT 1,
    retirado TEXT
);
CREATE UNIQUE INDEX calidad_campos_nombre ON calidad_campos (organizacion_id, nombre COLLATE NOCASE, COALESCE(tipo_id, 0))
    WHERE retirado IS NULL;
CREATE INDEX calidad_campos_tipo ON calidad_campos (tipo_id);

CREATE TABLE no_conformidad_datos (
    no_conformidad_id INTEGER NOT NULL REFERENCES no_conformidades(id) ON DELETE CASCADE,
    campo_id INTEGER NOT NULL REFERENCES calidad_campos(id) ON DELETE CASCADE,
    -- Cómo se llamaba y qué versión tenía el dato al rellenarlo: cambiarlo después no cambia lo ya apuntado.
    nombre TEXT NOT NULL,
    campo_version INTEGER NOT NULL,
    valor TEXT NOT NULL,
    PRIMARY KEY (no_conformidad_id, campo_id)
);
CREATE INDEX no_conformidad_datos_campo ON no_conformidad_datos (campo_id);
