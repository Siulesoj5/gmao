-- Recuento de lo que tiene cada persona: herramientas, EPI y aparatos. Ver docs/ingenieria/adr/0097-recuento-de-lo-entregado.md.
CREATE TABLE material_recuentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    nombre TEXT NOT NULL,
    -- Qué se cuenta, en palabras.
    alcance TEXT NOT NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    cerrado TEXT,
    cerrado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    justificacion TEXT NOT NULL DEFAULT ''
);
CREATE INDEX material_recuentos_org ON material_recuentos (organizacion_id);
CREATE INDEX material_recuentos_creado_por ON material_recuentos (creado_por);
CREATE INDEX material_recuentos_cerrado_por ON material_recuentos (cerrado_por);

CREATE TABLE material_recuento_lineas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recuento_id INTEGER NOT NULL REFERENCES material_recuentos(id) ON DELETE CASCADE,
    entrega_id INTEGER NOT NULL REFERENCES material_entregas(id) ON DELETE CASCADE,
    -- Lo que constaba al empezar o, si ya se ha contado, al contarlo.
    esperada REAL NOT NULL,
    contada REAL CHECK (contada >= 0),
    nota TEXT NOT NULL DEFAULT '',
    contada_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    contada_el TEXT,
    resolucion TEXT CHECK (resolucion IN ('perdido', 'desechado', 'correcta')),
    resolucion_nota TEXT NOT NULL DEFAULT '',
    resuelta_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    resuelta_el TEXT,
    UNIQUE (recuento_id, entrega_id)
);
CREATE INDEX material_recuento_lineas_entrega ON material_recuento_lineas (entrega_id);
CREATE INDEX material_recuento_lineas_contada_por ON material_recuento_lineas (contada_por);
CREATE INDEX material_recuento_lineas_resuelta_por ON material_recuento_lineas (resuelta_por);
