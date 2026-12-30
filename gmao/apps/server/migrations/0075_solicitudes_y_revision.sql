-- Solicitudes de compra y revisión de lo que llega. Ver docs/ingenieria/adr/0038-solicitudes-y-revision-de-lo-que-llega.md.
CREATE TABLE solicitudes_compra (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aprobada', 'rechazada', 'cancelada')),
    motivo TEXT NOT NULL,
    para_cuando TEXT,
    -- La orden de trabajo para la que hace falta, si es para una.
    orden_id INTEGER REFERENCES ordenes(id) ON DELETE SET NULL,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX solicitudes_compra_org ON solicitudes_compra (organizacion_id, estado);
CREATE INDEX solicitudes_compra_orden ON solicitudes_compra (orden_id);

-- Sin repuesto_id es algo que todavía no está en el catálogo: se describe, y se le pone artículo al pedirlo.
CREATE TABLE solicitud_compra_lineas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    solicitud_id INTEGER NOT NULL REFERENCES solicitudes_compra(id) ON DELETE CASCADE,
    repuesto_id INTEGER REFERENCES repuestos(id),
    descripcion TEXT NOT NULL DEFAULT '',
    cantidad REAL NOT NULL CHECK (cantidad > 0),
    -- Aproximado, para saber cuánto se está pidiendo gastar.
    precio REAL NOT NULL DEFAULT 0,
    aprobada REAL,
    CHECK (repuesto_id IS NOT NULL OR descripcion <> '')
);
CREATE INDEX solicitud_compra_lineas_solicitud ON solicitud_compra_lineas (solicitud_id);
CREATE INDEX solicitud_compra_lineas_repuesto ON solicitud_compra_lineas (repuesto_id);

-- Todo lo que se ha decidido sobre cada solicitud. No se cambia ni se borra.
CREATE TABLE solicitud_compra_pasos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    solicitud_id INTEGER NOT NULL REFERENCES solicitudes_compra(id) ON DELETE CASCADE,
    paso TEXT NOT NULL CHECK (paso IN ('enviada', 'corregida', 'aprobada', 'rechazada', 'cancelada')),
    importe REAL NOT NULL,
    comentario TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX solicitud_compra_pasos_solicitud ON solicitud_compra_pasos (solicitud_id);

ALTER TABLE pedido_lineas ADD COLUMN solicitud_linea_id INTEGER REFERENCES solicitud_compra_lineas(id) ON DELETE SET NULL;
CREATE INDEX pedido_lineas_solicitud ON pedido_lineas (solicitud_linea_id);
-- De lo recibido, lo que no se ha quedado (devuelto o desechado) y no se espera que repongan.
ALTER TABLE pedido_lineas ADD COLUMN devuelta REAL NOT NULL DEFAULT 0;

ALTER TABLE repuestos ADD COLUMN revisar_al_recibir INTEGER NOT NULL DEFAULT 0;

-- Lo que ha llegado y todavía no se puede usar. No cuenta en las existencias hasta que se acepta.
CREATE TABLE revisiones_entrada (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pedido_linea_id INTEGER NOT NULL REFERENCES pedido_lineas(id) ON DELETE CASCADE,
    almacen_id INTEGER NOT NULL REFERENCES almacenes(id),
    cantidad REAL NOT NULL CHECK (cantidad > 0),
    recibido_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    -- Vacías hasta que se decide. Entre las dos suman la cantidad.
    aceptada REAL,
    rechazada REAL,
    destino TEXT CHECK (destino IN ('reponer', 'devolver', 'desechar')),
    comentario TEXT NOT NULL DEFAULT '',
    decidido_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    decidido TEXT
);
CREATE INDEX revisiones_entrada_linea ON revisiones_entrada (pedido_linea_id);
CREATE INDEX revisiones_entrada_almacen ON revisiones_entrada (almacen_id, decidido);
