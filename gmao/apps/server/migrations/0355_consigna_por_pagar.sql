-- Lo gastado de un almacén en consigna que ya se ha acordado pagar a su dueño. Cada movimiento entra en una sola vez.
CREATE TABLE liquidaciones_consigna (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    almacen_id INTEGER NOT NULL REFERENCES almacenes(id),
    proveedor_id INTEGER NOT NULL REFERENCES proveedores(id),
    importe REAL NOT NULL,
    -- El número de la factura o el albarán.
    documento TEXT NOT NULL,
    notas TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id),
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX liquidaciones_consigna_org ON liquidaciones_consigna (organizacion_id, id);
CREATE INDEX liquidaciones_consigna_almacen ON liquidaciones_consigna (almacen_id);
CREATE INDEX liquidaciones_consigna_proveedor ON liquidaciones_consigna (proveedor_id);
CREATE INDEX liquidaciones_consigna_usuario ON liquidaciones_consigna (usuario_id);

CREATE TABLE liquidacion_lineas (
    liquidacion_id INTEGER NOT NULL REFERENCES liquidaciones_consigna(id) ON DELETE CASCADE,
    repuesto_id INTEGER NOT NULL REFERENCES repuestos(id),
    -- En negativo si se ha devuelto más de lo gastado.
    cantidad REAL NOT NULL,
    precio REAL NOT NULL CHECK (precio >= 0),
    PRIMARY KEY (liquidacion_id, repuesto_id)
);
CREATE INDEX liquidacion_lineas_repuesto ON liquidacion_lineas (repuesto_id);

ALTER TABLE movimientos ADD COLUMN liquidacion_id INTEGER REFERENCES liquidaciones_consigna(id);
CREATE INDEX movimientos_liquidacion ON movimientos (liquidacion_id) WHERE liquidacion_id IS NOT NULL;
CREATE INDEX movimientos_sin_liquidar ON movimientos (almacen_id) WHERE liquidacion_id IS NULL;
