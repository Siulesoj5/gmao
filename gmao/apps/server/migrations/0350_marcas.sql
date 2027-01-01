-- Las marcas de las máquinas y los repuestos: quién las fabrica, quién las vende o las repara y cómo se llamaban antes.
CREATE TABLE marcas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    -- La empresa que la fabrica, si no se llama igual.
    empresa TEXT NOT NULL DEFAULT '',
    pais TEXT NOT NULL DEFAULT '',
    web TEXT NOT NULL DEFAULT '',
    notas TEXT NOT NULL DEFAULT '',
    activo INTEGER NOT NULL DEFAULT 1,
    -- Si se juntó con otra, cuál se usa ahora.
    sustituida_por INTEGER REFERENCES marcas(id),
    creado_por INTEGER REFERENCES usuarios(id),
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX marcas_sustituida_por ON marcas (sustituida_por);
CREATE INDEX marcas_creado_por ON marcas (creado_por);

-- Todas las formas de escribirla, también la principal. Cada una es de una sola marca.
CREATE TABLE marca_nombres (
    clave TEXT PRIMARY KEY,
    marca_id INTEGER NOT NULL REFERENCES marcas(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL
);
CREATE INDEX marca_nombres_marca ON marca_nombres (marca_id);

CREATE TABLE marca_proveedores (
    marca_id INTEGER NOT NULL REFERENCES marcas(id) ON DELETE CASCADE,
    proveedor_id INTEGER NOT NULL REFERENCES proveedores(id),
    relacion TEXT NOT NULL CHECK (relacion IN ('fabricante', 'distribuidor', 'representante', 'servicio_tecnico')),
    desde TEXT,
    hasta TEXT,
    PRIMARY KEY (marca_id, proveedor_id, relacion)
);
CREATE INDEX marca_proveedores_proveedor ON marca_proveedores (proveedor_id);
