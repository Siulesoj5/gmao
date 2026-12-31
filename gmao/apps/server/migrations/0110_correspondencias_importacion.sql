-- Correspondencias para migrar desde otro programa: qué columna de su exportación es qué campo de aquí, qué valor suyo
-- es qué valor nuestro y qué poner cuando no lo trae. Cada organización guarda las suyas y las reutiliza en cada carga,
-- desde la pantalla o por la API. Ver docs/ingenieria/adr/0200-correspondencias-de-importacion.md.
CREATE TABLE correspondencias_importacion (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones (id),
    tipo TEXT NOT NULL CHECK (tipo IN ('activos', 'repuestos')),
    nombre TEXT NOT NULL CHECK (length(nombre) BETWEEN 1 AND 80),
    -- De dónde vienen los datos: «GMAO anterior», «ERP», «hoja del taller»… Solo para reconocerla.
    origen TEXT NOT NULL DEFAULT '' CHECK (length(origen) <= 80),
    -- {"columna de origen": "campo"}; las columnas con su forma normalizada (sin tildes, en minúsculas, con _).
    columnas TEXT NOT NULL CHECK (json_valid(columnas)),
    -- {"campo": {"valor de origen": "valor nuestro"}}
    valores TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(valores)),
    -- {"campo": "valor cuando la fila no lo trae"}
    fijos TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(fijos)),
    -- Cada cambio sube la versión: quien guarda con una versión vieja recibe un conflicto en vez de pisar el cambio.
    version INTEGER NOT NULL DEFAULT 1,
    creada TEXT NOT NULL,
    creada_por INTEGER REFERENCES usuarios (id),
    cambiada TEXT,
    cambiada_por INTEGER REFERENCES usuarios (id),
    -- Retirada: deja de ofrecerse, pero se conserva para saber con qué se hizo cada carga.
    retirada TEXT
);
CREATE UNIQUE INDEX correspondencias_nombre ON correspondencias_importacion (organizacion_id, tipo, nombre)
WHERE retirada IS NULL;

-- Con qué correspondencia se hizo cada carga.
ALTER TABLE importaciones ADD COLUMN correspondencia_id INTEGER REFERENCES correspondencias_importacion (id);
CREATE INDEX importaciones_correspondencia ON importaciones (correspondencia_id) WHERE correspondencia_id IS NOT NULL;
