-- Quién responde de cada máquina: de su mantenimiento y de su uso.
ALTER TABLE activos ADD COLUMN responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE activos ADD COLUMN operativo_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL;
CREATE INDEX activos_responsable ON activos (responsable_id);
CREATE INDEX activos_operativo ON activos (operativo_id);

-- De quién es y cómo se compró. Vacío: no se sabe.
ALTER TABLE activos ADD COLUMN titularidad TEXT NOT NULL DEFAULT ''
    CHECK (titularidad IN ('', 'propia', 'alquilada', 'leasing', 'cedida'));
ALTER TABLE activos ADD COLUMN fecha_compra TEXT;
ALTER TABLE activos ADD COLUMN vendedor_id INTEGER REFERENCES proveedores(id);
ALTER TABLE activos ADD COLUMN coste_compra REAL;
CREATE INDEX activos_vendedor ON activos (vendedor_id);

-- Por qué hay dos con el mismo número de serie, si es correcto.
ALTER TABLE activos ADD COLUMN serie_motivo TEXT NOT NULL DEFAULT '';
CREATE INDEX activos_serie ON activos (organizacion_id, numero_serie) WHERE numero_serie <> '';
