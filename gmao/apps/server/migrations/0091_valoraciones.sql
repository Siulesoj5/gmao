-- Valoración de los proveedores. Ver docs/ingenieria/adr/0074-valoracion-de-proveedores.md.
-- Con qué se valora. No se cambia: cada cambio es otra versión y vale la última.
CREATE TABLE valoracion_modelos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    para TEXT NOT NULL CHECK (para IN ('material', 'servicio')),
    numero INTEGER NOT NULL,
    -- [{criterio, peso}]
    criterios TEXT NOT NULL CHECK (json_valid(criterios)),
    meses INTEGER NOT NULL CHECK (meses BETWEEN 1 AND 60),
    minimo INTEGER NOT NULL CHECK (minimo BETWEEN 1 AND 100),
    bien REAL NOT NULL CHECK (bien BETWEEN 0 AND 100),
    mal REAL NOT NULL CHECK (mal BETWEEN 0 AND 100),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (organizacion_id, para, numero)
);
CREATE INDEX valoracion_modelos_creado_por ON valoracion_modelos (creado_por);

CREATE TABLE valoraciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    proveedor_id INTEGER NOT NULL REFERENCES proveedores(id) ON DELETE CASCADE,
    para TEXT NOT NULL CHECK (para IN ('material', 'servicio')),
    desde TEXT NOT NULL,
    hasta TEXT NOT NULL,
    -- Lo que salía ese día y con qué modelo: no cambia aunque lleguen más pedidos o se cambie el modelo.
    calculo TEXT NOT NULL CHECK (json_valid(calculo)),
    calculada REAL,
    nota REAL NOT NULL CHECK (nota BETWEEN 0 AND 100),
    -- Por qué la nota no es la calculada.
    motivo TEXT NOT NULL DEFAULT '',
    recomendacion TEXT NOT NULL CHECK (recomendacion IN ('mantener', 'condicionar', 'suspender', 'revisar')),
    condiciones TEXT NOT NULL DEFAULT '',
    plazo TEXT,
    estado TEXT NOT NULL DEFAULT 'propuesta' CHECK (estado IN ('propuesta', 'aprobada', 'descartada')),
    decidida_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    decidida TEXT,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX valoraciones_org ON valoraciones (organizacion_id, proveedor_id);
CREATE INDEX valoraciones_proveedor ON valoraciones (proveedor_id);
CREATE INDEX valoraciones_decidida_por ON valoraciones (decidida_por);
CREATE INDEX valoraciones_creado_por ON valoraciones (creado_por);
