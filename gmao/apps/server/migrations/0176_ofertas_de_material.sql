-- Pedir precio a varios proveedores de lo que se va a comprar. Ver docs/ingenieria/adr/0114-ofertas-de-material.md
CREATE TABLE ofertas_material (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    solicitud_id INTEGER NOT NULL REFERENCES solicitudes_compra(id) ON DELETE CASCADE,
    proveedor_id INTEGER NOT NULL REFERENCES proveedores(id),
    -- Si el proveedor la cambia, se guarda otra y esta queda como sustituida.
    version INTEGER NOT NULL DEFAULT 1,
    estado TEXT NOT NULL DEFAULT 'pedida' CHECK (estado IN ('pedida', 'recibida', 'sustituida', 'no_recibida')),
    limite TEXT,
    recibida TEXT,
    -- Sin IVA, en euros.
    portes REAL NOT NULL DEFAULT 0 CHECK (portes >= 0),
    plazo_dias INTEGER,
    garantia_meses INTEGER,
    valida_hasta TEXT,
    referencia TEXT NOT NULL DEFAULT '',
    condiciones TEXT NOT NULL DEFAULT '',
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX ofertas_material_solicitud ON ofertas_material (solicitud_id);
CREATE INDEX ofertas_material_proveedor ON ofertas_material (proveedor_id);
CREATE INDEX ofertas_material_creado_por ON ofertas_material (creado_por);

-- Lo que ofrece de cada cosa. Si de algo no dice nada, es que no lo tiene.
CREATE TABLE oferta_material_lineas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    oferta_id INTEGER NOT NULL REFERENCES ofertas_material(id) ON DELETE CASCADE,
    solicitud_linea_id INTEGER NOT NULL REFERENCES solicitud_compra_lineas(id) ON DELETE CASCADE,
    cantidad REAL NOT NULL CHECK (cantidad > 0),
    precio REAL NOT NULL CHECK (precio >= 0),
    -- En qué se diferencia de lo que se pidió.
    diferencia TEXT NOT NULL DEFAULT '',
    UNIQUE (oferta_id, solicitud_linea_id)
);
CREATE INDEX oferta_material_lineas_linea ON oferta_material_lineas (solicitud_linea_id);

-- Qué se eligió de cada oferta y por qué. No se cambia ni se borra.
CREATE TABLE oferta_material_elecciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    oferta_linea_id INTEGER NOT NULL REFERENCES oferta_material_lineas(id) ON DELETE CASCADE,
    pedido_id INTEGER REFERENCES pedidos(id) ON DELETE SET NULL,
    cantidad REAL NOT NULL CHECK (cantidad > 0),
    motivo TEXT NOT NULL,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX oferta_material_elecciones_linea ON oferta_material_elecciones (oferta_linea_id);
CREATE INDEX oferta_material_elecciones_pedido ON oferta_material_elecciones (pedido_id);
CREATE INDEX oferta_material_elecciones_usuario ON oferta_material_elecciones (usuario_id);
