-- Repasar cada cierto tiempo si compensa encargar fuera un trabajo. Ver docs/ingenieria/adr/0112-revisiones-de-externalizacion.md
CREATE TABLE externalizacion_revisiones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    proveedor_id INTEGER NOT NULL REFERENCES proveedores(id),
    -- NULL: todo lo que hace ese proveedor, no solo lo de un contrato.
    cobertura_id INTEGER REFERENCES coberturas(id),
    desde TEXT NOT NULL,
    hasta TEXT NOT NULL,
    -- JSON con lo que salía ese día. No cambia aunque después lleguen más datos.
    resultado TEXT NOT NULL,
    riesgos TEXT NOT NULL DEFAULT '',
    decision TEXT NOT NULL CHECK (decision IN ('seguir', 'cambiar', 'otro', 'dentro')),
    motivo TEXT NOT NULL,
    -- Cuándo toca volver a mirarlo.
    proxima TEXT,
    estado TEXT NOT NULL DEFAULT 'propuesta' CHECK (estado IN ('propuesta', 'aprobada', 'descartada')),
    respuesta TEXT NOT NULL DEFAULT '',
    decidida_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    decidida TEXT,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    CHECK (hasta >= desde)
);
CREATE INDEX externalizacion_revisiones_org ON externalizacion_revisiones (organizacion_id, proveedor_id);
CREATE INDEX externalizacion_revisiones_proveedor ON externalizacion_revisiones (proveedor_id);
CREATE INDEX externalizacion_revisiones_cobertura ON externalizacion_revisiones (cobertura_id);
CREATE INDEX externalizacion_revisiones_decidida ON externalizacion_revisiones (decidida_por);
CREATE INDEX externalizacion_revisiones_creado ON externalizacion_revisiones (creado_por);
ALTER TABLE acciones ADD COLUMN externalizacion_id INTEGER REFERENCES externalizacion_revisiones(id) ON DELETE CASCADE;
CREATE INDEX acciones_externalizacion ON acciones (externalizacion_id);
