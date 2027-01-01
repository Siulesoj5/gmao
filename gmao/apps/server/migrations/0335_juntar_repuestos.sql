-- Repuestos repetidos que se han juntado en uno. El que se quita no se borra: queda de baja, con su historia.
-- Ver docs/ingenieria/adr/0181-juntar-repuestos-repetidos.md.
CREATE TABLE repuesto_fusiones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    queda_id INTEGER NOT NULL REFERENCES repuestos(id),
    -- Uno solo se puede juntar una vez.
    quita_id INTEGER NOT NULL UNIQUE REFERENCES repuestos(id),
    motivo TEXT NOT NULL,
    -- Lo que ha pasado de uno a otro: lista JSON de {que, cuantos}.
    resumen TEXT NOT NULL,
    -- El precio medio de los dos antes de juntarlos.
    precio_queda REAL NOT NULL,
    precio_quita REAL NOT NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    CHECK (queda_id <> quita_id)
);
CREATE INDEX repuesto_fusiones_queda ON repuesto_fusiones (queda_id);
CREATE INDEX repuesto_fusiones_creado_por ON repuesto_fusiones (creado_por);
