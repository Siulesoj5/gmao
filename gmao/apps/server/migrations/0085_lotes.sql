-- Lotes, números de serie y caducidades. Ver docs/ingenieria/adr/0058-lotes-y-series.md.

-- Si de este repuesto hay que saber el lote o el número de serie de cada pieza.
ALTER TABLE repuestos ADD COLUMN control TEXT NOT NULL DEFAULT 'no' CHECK (control IN ('no', 'lote', 'serie'));

-- Cuánto queda de cada uno no se guarda: es la suma de sus movimientos.
CREATE TABLE lotes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    repuesto_id INTEGER NOT NULL REFERENCES repuestos(id) ON DELETE CASCADE,
    codigo TEXT NOT NULL COLLATE NOCASE,
    -- Último día en que se puede usar.
    caduca TEXT,
    certificado TEXT NOT NULL DEFAULT '',
    -- Por qué no se puede usar. Vacío: se puede.
    retirado TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (organizacion_id, repuesto_id, codigo)
);
CREATE INDEX lotes_repuesto ON lotes (repuesto_id);
CREATE INDEX lotes_caduca ON lotes (caduca);

ALTER TABLE movimientos ADD COLUMN lote_id INTEGER REFERENCES lotes(id);
CREATE INDEX movimientos_lote ON movimientos (lote_id);
