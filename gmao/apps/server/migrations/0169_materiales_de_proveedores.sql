-- Lo que un proveedor trae o se lleva en una orden. Ver docs/ingenieria/adr/0106-materiales-y-pendientes-de-proveedores.md.

CREATE TABLE orden_materiales_proveedor (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    proveedor_id INTEGER NOT NULL REFERENCES proveedores(id),
    -- pone: lo monta y se queda. deja: es suyo y se queda aquí un tiempo. se_lleva: es nuestro y tiene que volver.
    -- retira: es nuestro y no vuelve.
    que TEXT NOT NULL CHECK (que IN ('pone', 'deja', 'se_lleva', 'retira')),
    concepto TEXT NOT NULL,
    cantidad REAL NOT NULL CHECK (cantidad > 0),
    unidad TEXT NOT NULL DEFAULT 'ud',
    referencia TEXT NOT NULL DEFAULT '',
    -- Solo se queda en esta base: no sale a la base global.
    lote TEXT NOT NULL DEFAULT '',
    -- Por qué se lo lleva, o quién paga lo que pone.
    motivo TEXT NOT NULL DEFAULT '' CHECK (
        motivo IN ('', 'incluido', 'aparte', 'reparar', 'garantia', 'prestado', 'residuo', 'devolucion')
    ),
    -- Cuándo tiene que volver a su dueño.
    antes_de TEXT,
    vuelto TEXT,
    como TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE INDEX orden_materiales_proveedor_orden ON orden_materiales_proveedor (orden_id);
CREATE INDEX orden_materiales_proveedor_proveedor ON orden_materiales_proveedor (proveedor_id);
CREATE INDEX orden_materiales_proveedor_fuera ON orden_materiales_proveedor (que, vuelto);
CREATE INDEX orden_materiales_proveedor_creado_por ON orden_materiales_proveedor (creado_por);
