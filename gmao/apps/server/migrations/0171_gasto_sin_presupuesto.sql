-- Encargos aprobados sin que llegara el presupuesto. Ver docs/ingenieria/adr/0108-encargos-que-no-caben-en-el-presupuesto.md.
CREATE TABLE gasto_excesos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    anio INTEGER NOT NULL,
    importe REAL NOT NULL,
    -- Cuánto faltaba en el presupuesto al aprobarlo.
    falta REAL NOT NULL CHECK (falta > 0),
    urgente INTEGER NOT NULL DEFAULT 0,
    motivo TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    -- Qué se ha hecho después: ampliar el presupuesto, pasarlo de otra máquina, recortar otra cosa…
    resuelto TEXT,
    resuelto_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    solucion TEXT NOT NULL DEFAULT ''
);
CREATE INDEX gasto_excesos_organizacion ON gasto_excesos (organizacion_id, anio);
CREATE INDEX gasto_excesos_orden ON gasto_excesos (orden_id);
CREATE INDEX gasto_excesos_creado_por ON gasto_excesos (creado_por);
CREATE INDEX gasto_excesos_resuelto_por ON gasto_excesos (resuelto_por);
