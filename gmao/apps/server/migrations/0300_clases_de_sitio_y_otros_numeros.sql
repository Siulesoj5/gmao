-- Qué es cada ubicación y los números que una máquina tiene en otros sitios.
-- Ver docs/ingenieria/adr/0139-clases-de-sitio-y-otros-numeros.md.
-- Vacío: sin decir. En minúsculas, las del programa; en mayúsculas, las de la organización.
ALTER TABLE ubicaciones ADD COLUMN tipo TEXT NOT NULL DEFAULT '';
CREATE TABLE ubicacion_tipos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    codigo TEXT NOT NULL,
    nombre TEXT NOT NULL,
    -- Cuanto más alto, más adentro. Un sitio no puede ir dentro de otro que sea de más adentro.
    nivel INTEGER NOT NULL CHECK (nivel BETWEEN 1 AND 99),
    activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (organizacion_id, codigo)
);
CREATE INDEX ubicacion_tipos_creado_por ON ubicacion_tipos (creado_por);

CREATE TABLE activo_externos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    tipo TEXT NOT NULL CHECK (tipo IN ('erp', 'inventario', 'etiqueta', 'fabricante', 'otro')),
    -- De qué programa o de quién es el número.
    origen TEXT NOT NULL DEFAULT '',
    valor TEXT NOT NULL,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (activo_id, tipo, origen, valor)
);
CREATE INDEX activo_externos_valor ON activo_externos (valor);
CREATE INDEX activo_externos_creado_por ON activo_externos (creado_por);
