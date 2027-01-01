-- Qué máquinas puede atender cada proveedor, y cuáles no. Ver docs/ingenieria/adr/0105-alcance-de-proveedores.md.

CREATE TABLE proveedor_alcance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    proveedor_id INTEGER NOT NULL REFERENCES proveedores(id),
    -- Una máquina, una clase o un fabricante, con su modelo o con todos.
    activo_id INTEGER REFERENCES activos(id) ON DELETE CASCADE,
    clase_id INTEGER REFERENCES tax_clases(id),
    fabricante TEXT NOT NULL DEFAULT '',
    modelo TEXT NOT NULL DEFAULT '',
    -- Vacía, para todo.
    especialidad TEXT NOT NULL DEFAULT '',
    trato TEXT NOT NULL CHECK (trato IN ('preferente', 'alternativo', 'excluido')),
    nota TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    CHECK ((activo_id IS NOT NULL) + (clase_id IS NOT NULL) + (fabricante <> '') = 1),
    CHECK (modelo = '' OR fabricante <> '')
);
-- Una sola regla por proveedor para lo mismo.
CREATE UNIQUE INDEX proveedor_alcance_unico ON proveedor_alcance (
    organizacion_id, proveedor_id, IFNULL(activo_id, 0), IFNULL(clase_id, 0), lower(fabricante), lower(modelo), especialidad
);
CREATE INDEX proveedor_alcance_proveedor ON proveedor_alcance (proveedor_id);
CREATE INDEX proveedor_alcance_activo ON proveedor_alcance (activo_id);
CREATE INDEX proveedor_alcance_clase ON proveedor_alcance (clase_id);
CREATE INDEX proveedor_alcance_creado_por ON proveedor_alcance (creado_por);
