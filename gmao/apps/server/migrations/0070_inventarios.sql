-- Inventario físico de las máquinas. Ver docs/ingenieria/adr/0033-inventario-de-maquinas.md.
CREATE TABLE inventarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL,
    ubicacion_id INTEGER REFERENCES ubicaciones(id) ON DELETE SET NULL,
    clase_id INTEGER REFERENCES tax_clases(id) ON DELETE SET NULL,
    alcance TEXT NOT NULL,
    estado TEXT NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'cerrado')),
    justificacion TEXT NOT NULL DEFAULT '',
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    cerrado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    cerrado TEXT
);
CREATE INDEX inventarios_organizacion ON inventarios (organizacion_id, id);

-- Una fila por máquina prevista al empezar (`prevista` = 1) y por cada una encontrada sin estarlo. Sin `resultado`, está
-- pendiente. `esperada` y `vista` guardan la ruta tal como se leía ese día.
CREATE TABLE inventario_lineas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    inventario_id INTEGER NOT NULL REFERENCES inventarios(id) ON DELETE CASCADE,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    prevista INTEGER NOT NULL,
    esperada_id INTEGER REFERENCES ubicaciones(id) ON DELETE SET NULL,
    esperada TEXT NOT NULL DEFAULT '',
    resultado TEXT CHECK (resultado IN ('localizada', 'otro_sitio', 'no_localizada')),
    vista_id INTEGER REFERENCES ubicaciones(id) ON DELETE SET NULL,
    vista TEXT NOT NULL DEFAULT '',
    condicion TEXT NOT NULL DEFAULT '',
    nota TEXT NOT NULL DEFAULT '',
    comprobada_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    comprobada TEXT,
    resolucion TEXT CHECK (resolucion IN ('traslado', 'investigar', 'baja', 'correcta')),
    resolucion_nota TEXT NOT NULL DEFAULT '',
    resuelta_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    resuelta TEXT,
    UNIQUE (inventario_id, activo_id)
);
CREATE INDEX inventario_lineas_activo ON inventario_lineas (activo_id);
