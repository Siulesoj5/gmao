-- Dónde se puede guardar cada cosa (ADR 0194): a qué temperatura, qué peligros tiene y cuánto cabe. Sin decir nada, no se
-- mira nada. Los peligros son los del etiquetado de productos químicos: una lista de palabras en JSON.
CREATE TABLE repuesto_guardado (
    repuesto_id INTEGER PRIMARY KEY REFERENCES repuestos(id) ON DELETE CASCADE,
    temp_min REAL,
    temp_max REAL,
    peligros TEXT NOT NULL DEFAULT '[]',
    nota TEXT NOT NULL DEFAULT '',
    CHECK (temp_min IS NULL OR temp_max IS NULL OR temp_min <= temp_max)
);

-- Entre qué temperaturas está el almacén y para qué peligros está preparado.
ALTER TABLE almacenes ADD COLUMN temp_min REAL;
ALTER TABLE almacenes ADD COLUMN temp_max REAL;
ALTER TABLE almacenes ADD COLUMN peligros TEXT NOT NULL DEFAULT '[]';

-- Cuánto cabe en su sitio. NULL: no se sabe.
ALTER TABLE existencias ADD COLUMN cabe REAL CHECK (cabe IS NULL OR cabe > 0);
