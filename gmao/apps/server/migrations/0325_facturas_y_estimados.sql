-- Gastos apuntados con un importe estimado porque la factura no ha llegado, y dinero que vuelve de un gasto concreto.
-- Ver docs/ingenieria/adr/0170-estimado-y-factura.md.
ALTER TABLE cargos ADD COLUMN estimado INTEGER NOT NULL DEFAULT 0 CHECK (estimado IN (0, 1));
-- Lo que se había estimado, cuando ya ha llegado la factura.
ALTER TABLE cargos ADD COLUMN importe_estimado REAL;
ALTER TABLE cargos ADD COLUMN confirmado TEXT;
ALTER TABLE cargos ADD COLUMN confirmado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE cargos ADD COLUMN de_cargo_id INTEGER REFERENCES cargos(id) ON DELETE SET NULL;
CREATE INDEX cargos_confirmado_por ON cargos (confirmado_por);
CREATE INDEX cargos_de_cargo ON cargos (de_cargo_id);

-- 1: lo que cuesta el proveedor es una estimación hasta que llegue su factura.
ALTER TABLE ordenes ADD COLUMN factura_pendiente INTEGER NOT NULL DEFAULT 0 CHECK (factura_pendiente IN (0, 1));

-- Cada factura o corrección de lo que cobra el proveedor por una orden. La última es la que cuenta.
CREATE TABLE orden_facturas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    documento TEXT NOT NULL,
    fecha TEXT NOT NULL,
    importe REAL NOT NULL CHECK (importe >= 0),
    -- Lo que había apuntado antes. NULL: nada.
    antes REAL,
    motivo TEXT NOT NULL DEFAULT '',
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX orden_facturas_orden ON orden_facturas (orden_id);
CREATE INDEX orden_facturas_creado_por ON orden_facturas (creado_por);
