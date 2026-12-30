-- Traslados, correcciones y recuentos del almacén. Ver docs/ingenieria/adr/0037-traslados-y-recuentos.md.
CREATE TABLE recuentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    almacen_id INTEGER NOT NULL REFERENCES almacenes(id),
    nombre TEXT NOT NULL,
    estado TEXT NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'cerrado')),
    -- Por qué se cerró sin contarlo todo.
    justificacion TEXT NOT NULL DEFAULT '',
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    cerrado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    cerrado TEXT
);
CREATE INDEX recuentos_almacen ON recuentos (almacen_id, estado);

-- `prevista`: lo que decía el programa al empezar. `habia`: lo que decía justo al contarlo, que es con lo que se compara.
CREATE TABLE recuento_lineas (
    recuento_id INTEGER NOT NULL REFERENCES recuentos(id) ON DELETE CASCADE,
    repuesto_id INTEGER NOT NULL REFERENCES repuestos(id) ON DELETE CASCADE,
    prevista REAL NOT NULL,
    habia REAL,
    contada REAL,
    -- Lo que salió la vez anterior, si se ha contado más de una.
    anterior REAL,
    contada_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    contada_en TEXT,
    PRIMARY KEY (recuento_id, repuesto_id)
);
CREATE INDEX recuento_lineas_repuesto ON recuento_lineas (repuesto_id);

ALTER TABLE movimientos ADD COLUMN recuento_id INTEGER REFERENCES recuentos(id) ON DELETE SET NULL;
CREATE INDEX movimientos_recuento ON movimientos (recuento_id);
-- El movimiento que deja sin efecto. Cada uno se corrige una sola vez.
ALTER TABLE movimientos ADD COLUMN corrige_id INTEGER REFERENCES movimientos(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX movimientos_corrige ON movimientos (corrige_id);
