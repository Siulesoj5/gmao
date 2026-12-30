-- Ofertas, tiempos y reclamaciones de los trabajos de proveedores. Ver docs/ingenieria/adr/0052-servicios-del-proveedor.md.

-- Las horas en que el contrato dice que llegan y que lo dejan resuelto.
ALTER TABLE coberturas ADD COLUMN horas_llegada REAL CHECK (horas_llegada > 0);
ALTER TABLE coberturas ADD COLUMN horas_solucion REAL CHECK (horas_solucion > 0);

CREATE TABLE ofertas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    proveedor_id INTEGER NOT NULL REFERENCES proveedores(id),
    -- Si el proveedor la cambia, se guarda otra y esta queda como sustituida.
    version INTEGER NOT NULL DEFAULT 1,
    estado TEXT NOT NULL DEFAULT 'pedida'
        CHECK (estado IN ('pedida', 'recibida', 'elegida', 'sustituida', 'no_recibida')),
    pide TEXT NOT NULL,
    limite TEXT,
    recibida TEXT,
    -- Sin IVA, en euros.
    importe REAL CHECK (importe >= 0),
    plazo_dias INTEGER,
    garantia_meses INTEGER,
    valida_hasta TEXT,
    referencia TEXT NOT NULL DEFAULT '',
    excluye TEXT NOT NULL DEFAULT '',
    motivo TEXT NOT NULL DEFAULT '',
    decidida TEXT,
    decidida_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX ofertas_orden ON ofertas (orden_id);
CREATE INDEX ofertas_proveedor ON ofertas (proveedor_id);
CREATE INDEX ofertas_decidida_por ON ofertas (decidida_por);
CREATE INDEX ofertas_creado_por ON ofertas (creado_por);

CREATE TABLE orden_tiempos_proveedor (
    orden_id INTEGER PRIMARY KEY REFERENCES ordenes(id) ON DELETE CASCADE,
    avisado TEXT NOT NULL,
    llega TEXT,
    resuelve TEXT,
    -- Lo que ha esperado por culpa nuestra: se descuenta, pero el tiempo entero se sigue viendo.
    espera_horas REAL NOT NULL DEFAULT 0 CHECK (espera_horas >= 0),
    espera_motivo TEXT NOT NULL DEFAULT '',
    -- Lo que pedía el contrato cuando se le avisó: cambiarlo después no toca esta orden.
    horas_llegada REAL,
    horas_solucion REAL
);

CREATE TABLE reclamaciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    cobertura_id INTEGER NOT NULL REFERENCES coberturas(id),
    pide TEXT NOT NULL CHECK (pide IN ('reparacion', 'sustitucion', 'abono')),
    detalle TEXT NOT NULL,
    estado TEXT NOT NULL DEFAULT 'enviada'
        CHECK (estado IN ('enviada', 'aceptada', 'parcial', 'rechazada', 'resuelta', 'retirada')),
    enviada TEXT NOT NULL,
    referencia TEXT NOT NULL DEFAULT '',
    importe REAL CHECK (importe > 0),
    importe_aceptado REAL CHECK (importe_aceptado >= 0),
    respuesta TEXT NOT NULL DEFAULT '',
    respondida TEXT,
    resultado TEXT NOT NULL DEFAULT '',
    cerrada TEXT,
    cargo_id INTEGER REFERENCES cargos(id) ON DELETE SET NULL,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX reclamaciones_orden ON reclamaciones (orden_id);
CREATE INDEX reclamaciones_cobertura ON reclamaciones (cobertura_id);
CREATE INDEX reclamaciones_cargo ON reclamaciones (cargo_id);
CREATE INDEX reclamaciones_creado_por ON reclamaciones (creado_por);

-- Los maestros cuentan cuántas órdenes usan cada motivo: sin índice se leían todas por cada uno.
CREATE INDEX ordenes_motivo_externalizacion ON ordenes (motivo_externalizacion);
