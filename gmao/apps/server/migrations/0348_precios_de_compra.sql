-- Lo que ha pedido cada proveedor por un repuesto y desde cuándo. Solo se añaden filas: la última es la que vale.
CREATE TABLE precios_de_compra (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repuesto_id INTEGER NOT NULL REFERENCES repuestos(id),
    proveedor_id INTEGER NOT NULL REFERENCES proveedores(id),
    marca TEXT NOT NULL DEFAULT '',
    referencia_fabricante TEXT NOT NULL DEFAULT '',
    precio REAL,
    plazo_dias INTEGER,
    lote REAL NOT NULL DEFAULT 1,
    envase TEXT NOT NULL DEFAULT '',
    desde TEXT NOT NULL,
    -- De dónde sale: la tarifa del año, una oferta, una llamada…
    origen TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id),
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX precios_de_compra_repuesto ON precios_de_compra (repuesto_id, proveedor_id);
CREATE INDEX precios_de_compra_proveedor ON precios_de_compra (proveedor_id);
CREATE INDEX precios_de_compra_usuario ON precios_de_compra (usuario_id);

INSERT INTO precios_de_compra (repuesto_id, proveedor_id, marca, referencia_fabricante, precio, plazo_dias, lote,
    envase, desde, origen)
SELECT repuesto_id, proveedor_id, marca, referencia_fabricante, precio, plazo_dias, lote, envase, date(creado),
    'Lo que ya estaba apuntado'
FROM repuesto_proveedores WHERE precio IS NOT NULL OR plazo_dias IS NOT NULL;
