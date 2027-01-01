-- Una máquina que no está en su sitio: dónde está, quién la tiene y cuándo vuelve.
-- Ver docs/ingenieria/adr/0142-maquinas-fuera-de-su-sitio.md.
CREATE TABLE activo_salidas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    motivo TEXT NOT NULL CHECK (motivo IN ('prestada', 'reparacion', 'almacen', 'traslado', 'obra', 'otro')),
    donde TEXT NOT NULL,
    -- Quién responde de ella mientras tanto: alguien de la casa o un proveedor.
    persona_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    proveedor_id INTEGER REFERENCES proveedores(id),
    salida TEXT NOT NULL,
    -- NULL: no se sabe.
    vuelve TEXT,
    nota TEXT NOT NULL DEFAULT '',
    apuntada_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    vuelta TEXT,
    como_vuelve TEXT NOT NULL DEFAULT '' CHECK (como_vuelve IN ('', 'bien', 'mal')),
    nota_vuelta TEXT NOT NULL DEFAULT '',
    vuelta_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE INDEX activo_salidas_activo ON activo_salidas (activo_id);
CREATE UNIQUE INDEX activo_salidas_fuera ON activo_salidas (activo_id) WHERE vuelta IS NULL;
CREATE INDEX activo_salidas_persona ON activo_salidas (persona_id);
CREATE INDEX activo_salidas_proveedor ON activo_salidas (proveedor_id);
CREATE INDEX activo_salidas_apuntada_por ON activo_salidas (apuntada_por);
CREATE INDEX activo_salidas_vuelta_por ON activo_salidas (vuelta_por);
