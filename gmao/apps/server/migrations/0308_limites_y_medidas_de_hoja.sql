-- Los límites que tenía antes un punto de medida, y medidas traídas de otro programa.
-- Ver docs/ingenieria/adr/0147-limites-y-medidas-de-hoja.md.
CREATE TABLE punto_limites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    punto_id INTEGER NOT NULL REFERENCES puntos_medida(id) ON DELETE CASCADE,
    -- El día en que se cambiaron. Valen para las medidas de antes de ese día.
    hasta TEXT NOT NULL,
    sentido TEXT NOT NULL CHECK (sentido IN ('sube', 'baja')),
    valor_alerta REAL,
    valor_alarma REAL NOT NULL,
    -- Por qué se cambiaron.
    motivo TEXT NOT NULL,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX punto_limites_punto ON punto_limites (punto_id, hasta);
CREATE INDEX punto_limites_usuario ON punto_limites (usuario_id);

-- El identificador que tiene la medida en el programa o el aparato del que viene: no entra dos veces.
ALTER TABLE lecturas ADD COLUMN origen_id TEXT;
CREATE UNIQUE INDEX lecturas_origen ON lecturas (punto_id, origen_id) WHERE origen_id IS NOT NULL;
