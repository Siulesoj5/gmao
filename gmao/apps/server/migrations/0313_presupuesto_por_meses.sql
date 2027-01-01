-- Qué parte del presupuesto del año se espera gastar cada mes. Sin filas, a partes iguales.
-- Ver docs/ingenieria/adr/0153-presupuesto-por-meses.md.
CREATE TABLE presupuesto_meses (
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    anio INTEGER NOT NULL,
    mes INTEGER NOT NULL CHECK (mes BETWEEN 1 AND 12),
    pct REAL NOT NULL CHECK (pct BETWEEN 0 AND 100),
    PRIMARY KEY (organizacion_id, anio, mes)
);
