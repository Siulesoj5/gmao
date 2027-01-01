-- Lo que reclama un cliente o se reclama a un proveedor por una no conformidad.
-- Ver docs/ingenieria/adr/0151-reclamaciones-de-calidad.md.
CREATE TABLE no_conformidad_reclamaciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    no_conformidad_id INTEGER NOT NULL REFERENCES no_conformidades(id) ON DELETE CASCADE,
    de TEXT NOT NULL CHECK (de IN ('cliente', 'proveedor')),
    -- El cliente va escrito: el programa no lleva una lista de clientes.
    cliente TEXT NOT NULL DEFAULT '',
    proveedor_id INTEGER REFERENCES proveedores(id),
    -- El número que le da el otro.
    referencia TEXT NOT NULL DEFAULT '',
    texto TEXT NOT NULL,
    fecha TEXT NOT NULL,
    limite TEXT,
    estado TEXT NOT NULL DEFAULT 'pendiente'
        CHECK (estado IN ('pendiente', 'aceptada', 'parcial', 'rechazada', 'retirada')),
    respuesta TEXT NOT NULL DEFAULT '',
    contestada TEXT,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    CHECK ((de = 'cliente') = (cliente <> '') AND (de = 'proveedor') = (proveedor_id IS NOT NULL))
);
CREATE INDEX no_conformidad_reclamaciones_nc ON no_conformidad_reclamaciones (no_conformidad_id);
CREATE INDEX no_conformidad_reclamaciones_estado ON no_conformidad_reclamaciones (estado, limite);
CREATE INDEX no_conformidad_reclamaciones_proveedor ON no_conformidad_reclamaciones (proveedor_id);
CREATE INDEX no_conformidad_reclamaciones_creado_por ON no_conformidad_reclamaciones (creado_por);
