-- Cada carga desde una hoja de cálculo que se ha consolidado: qué se cargó, quién, cuándo y qué se encontró después.
-- Ver docs/ingenieria/adr/0048-importaciones-con-informe-y-conciliacion.md.
CREATE TABLE importaciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones (id),
    tipo TEXT NOT NULL CHECK (tipo IN ('activos', 'repuestos')),
    -- El nombre del archivo, tal como lo eligió la persona; puede quedar vacío.
    archivo TEXT NOT NULL DEFAULT '',
    filas INTEGER NOT NULL,
    creadas INTEGER NOT NULL,
    -- Conciliación: cuántas de las creadas se han vuelto a encontrar después de consolidar.
    encontradas INTEGER,
    creada TEXT NOT NULL,
    creada_por INTEGER REFERENCES usuarios (id)
);
CREATE INDEX importaciones_org ON importaciones (organizacion_id, id);

-- Qué fila de la hoja dio qué código, para saber de dónde salió cada ficha.
CREATE TABLE importacion_altas (
    importacion_id INTEGER NOT NULL REFERENCES importaciones (id),
    fila INTEGER NOT NULL,
    codigo TEXT NOT NULL,
    PRIMARY KEY (importacion_id, fila)
);
