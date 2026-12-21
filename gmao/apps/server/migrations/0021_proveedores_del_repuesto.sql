-- Varios proveedores por repuesto y repuestos equivalentes, para la lista de compra.
--
-- repuesto_proveedores: a quién se le puede comprar cada repuesto, de qué marca (la misma pieza puede venir de
-- fabricantes distintos con referencias distintas), con su referencia, su precio, su plazo y el lote en que lo vende.
-- Uno es el habitual: el que se propone al pedir. repuestos.proveedor_id y repuestos.referencia_proveedor siguen siendo
-- los del habitual, para lo que ya los usa.
-- precio: el pactado o de tarifa; NULL si no se sabe (se usa el precio medio del repuesto).
-- plazo_dias: NULL si es el del proveedor (proveedores.plazo_entrega_dias).
-- lote: se pide en múltiplos de esta cantidad (cajas de 10, rollos de 50 m…).
--
-- repuesto_equivalentes: pares de repuestos que sirven igual (otra marca, otra referencia). Se guarda cada par una
-- vez, con el id menor primero. Al pedir uno, si un equivalente tiene existencias, se avisa.
--
-- proveedores.pedido_minimo: importe mínimo por pedido, si lo tiene (en euros, sin IVA).
-- Las migraciones nunca se cambian una vez publicadas: se añade otra.
CREATE TABLE repuesto_proveedores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repuesto_id INTEGER NOT NULL REFERENCES repuestos(id) ON DELETE CASCADE,
    proveedor_id INTEGER NOT NULL REFERENCES proveedores(id),
    marca TEXT NOT NULL DEFAULT '',
    referencia_fabricante TEXT NOT NULL DEFAULT '',
    referencia_proveedor TEXT NOT NULL DEFAULT '',
    precio REAL,
    plazo_dias INTEGER,
    lote REAL NOT NULL DEFAULT 1,
    habitual INTEGER NOT NULL DEFAULT 0,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX repuesto_proveedores_repuesto ON repuesto_proveedores (repuesto_id);
CREATE UNIQUE INDEX repuesto_proveedores_unico
    ON repuesto_proveedores (repuesto_id, proveedor_id, lower(marca), lower(referencia_fabricante));

-- El proveedor que ya tenía cada repuesto pasa a ser su habitual, con la marca y la referencia del repuesto.
INSERT INTO repuesto_proveedores (repuesto_id, proveedor_id, marca, referencia_fabricante, referencia_proveedor, habitual)
SELECT id, proveedor_id, fabricante, referencia_fabricante, referencia_proveedor, 1
FROM repuestos WHERE proveedor_id IS NOT NULL;

CREATE TABLE repuesto_equivalentes (
    repuesto_a INTEGER NOT NULL REFERENCES repuestos(id) ON DELETE CASCADE,
    repuesto_b INTEGER NOT NULL REFERENCES repuestos(id) ON DELETE CASCADE,
    PRIMARY KEY (repuesto_a, repuesto_b),
    CHECK (repuesto_a < repuesto_b)
);

ALTER TABLE proveedores ADD COLUMN pedido_minimo REAL;

-- Índices para buscar por el otro lado: los repuestos de un proveedor y los equivalentes de un repuesto.
CREATE INDEX repuesto_proveedores_proveedor ON repuesto_proveedores (proveedor_id);
CREATE INDEX repuesto_equivalentes_b ON repuesto_equivalentes (repuesto_b);
