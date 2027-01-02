-- Lo que no se puede gastar de un repuesto sin permiso, en cada organización. Al cambiarlo se retira la fila y se pone
-- otra, para que quede lo que había.
CREATE TABLE material_protegido (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    repuesto_id INTEGER NOT NULL REFERENCES repuestos(id) ON DELETE CASCADE,
    cantidad REAL NOT NULL CHECK (cantidad > 0),
    -- Quien da el permiso no puede ser quien lo pide ni quien lo saca.
    dos_personas INTEGER NOT NULL DEFAULT 0 CHECK (dos_personas IN (0, 1)),
    motivo TEXT NOT NULL,
    usuario_id INTEGER REFERENCES usuarios(id),
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    retirado TEXT,
    retirado_por INTEGER REFERENCES usuarios(id)
);
CREATE UNIQUE INDEX material_protegido_vigente ON material_protegido (organizacion_id, repuesto_id)
    WHERE retirado IS NULL;
CREATE INDEX material_protegido_repuesto ON material_protegido (repuesto_id);
CREATE INDEX material_protegido_usuario ON material_protegido (usuario_id);
CREATE INDEX material_protegido_retirado_por ON material_protegido (retirado_por);

CREATE TABLE autorizaciones_protegido (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    repuesto_id INTEGER NOT NULL REFERENCES repuestos(id) ON DELETE CASCADE,
    -- NULL: no es para ninguna orden en concreto.
    orden_id INTEGER REFERENCES ordenes(id) ON DELETE CASCADE,
    cantidad REAL NOT NULL CHECK (cantidad > 0),
    hasta TEXT NOT NULL,
    motivo TEXT NOT NULL,
    estado TEXT NOT NULL CHECK (estado IN ('pedida', 'vale', 'rechazada', 'retirada')),
    pedido_por INTEGER REFERENCES usuarios(id),
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    decidido_por INTEGER REFERENCES usuarios(id),
    decidido TEXT,
    respuesta TEXT NOT NULL DEFAULT ''
);
CREATE INDEX autorizaciones_protegido_org ON autorizaciones_protegido (organizacion_id, repuesto_id, estado);
CREATE INDEX autorizaciones_protegido_repuesto ON autorizaciones_protegido (repuesto_id);
CREATE INDEX autorizaciones_protegido_orden ON autorizaciones_protegido (orden_id);
CREATE INDEX autorizaciones_protegido_pedido ON autorizaciones_protegido (pedido_por);
CREATE INDEX autorizaciones_protegido_decidido ON autorizaciones_protegido (decidido_por);

-- Con qué autorización salió, y cuánto era de lo protegido. Lo devuelto va en negativo.
ALTER TABLE movimientos ADD COLUMN autorizacion_id INTEGER REFERENCES autorizaciones_protegido(id);
ALTER TABLE movimientos ADD COLUMN protegida REAL;
CREATE INDEX movimientos_autorizacion ON movimientos (autorizacion_id) WHERE autorizacion_id IS NOT NULL;
