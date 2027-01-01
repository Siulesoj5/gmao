-- Proveedores dados de alta dos veces que se juntan en uno (ADR 0187). El que se quita sigue ahí, de baja, para que lo
-- que se hizo con él siga diciendo lo que decía.
CREATE TABLE proveedor_fusiones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    queda_id INTEGER NOT NULL REFERENCES proveedores(id),
    -- Uno solo se puede juntar una vez.
    quita_id INTEGER NOT NULL UNIQUE REFERENCES proveedores(id),
    motivo TEXT NOT NULL,
    -- Lo que ha pasado de uno a otro: lista JSON de {que, cuantos}.
    resumen TEXT NOT NULL CHECK (json_valid(resumen)),
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    CHECK (queda_id <> quita_id)
);
CREATE INDEX proveedor_fusiones_queda ON proveedor_fusiones (queda_id);
CREATE INDEX proveedor_fusiones_creado_por ON proveedor_fusiones (creado_por);

-- Parejas que se parecen pero son dos empresas: se dice por qué y dejan de salir.
CREATE TABLE proveedor_distintos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    a_id INTEGER NOT NULL REFERENCES proveedores(id),
    b_id INTEGER NOT NULL REFERENCES proveedores(id),
    motivo TEXT NOT NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    CHECK (a_id < b_id),
    UNIQUE (a_id, b_id)
);
CREATE INDEX proveedor_distintos_b ON proveedor_distintos (b_id);
CREATE INDEX proveedor_distintos_creado_por ON proveedor_distintos (creado_por);
