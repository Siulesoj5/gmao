-- Cuándo viene el proveedor y si se acepta su trabajo. Ver docs/ingenieria/adr/0103-visitas-y-recepcion-de-trabajos.md.

CREATE TABLE visitas_proveedor (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    proveedor_id INTEGER NOT NULL REFERENCES proveedores(id),
    -- Día y hora de aquí.
    dia TEXT NOT NULL,
    hora TEXT NOT NULL,
    horas REAL NOT NULL,
    -- El primer día que se acordó.
    primer_dia TEXT NOT NULL,
    -- Quién le recibe.
    responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    estado TEXT NOT NULL DEFAULT 'propuesta' CHECK (estado IN ('propuesta', 'confirmada', 'hecha', 'no_vino', 'anulada')),
    nota TEXT NOT NULL DEFAULT '',
    motivo TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE INDEX visitas_proveedor_orden ON visitas_proveedor (orden_id);
CREATE INDEX visitas_proveedor_proveedor ON visitas_proveedor (proveedor_id);
CREATE INDEX visitas_proveedor_dia ON visitas_proveedor (dia);
CREATE INDEX visitas_proveedor_responsable ON visitas_proveedor (responsable_id);
CREATE INDEX visitas_proveedor_creado_por ON visitas_proveedor (creado_por);

CREATE TABLE visita_cambios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    visita_id INTEGER NOT NULL REFERENCES visitas_proveedor(id) ON DELETE CASCADE,
    antes TEXT NOT NULL,
    despues TEXT NOT NULL,
    -- Quién la ha movido.
    de TEXT NOT NULL CHECK (de IN ('proveedor', 'nosotros')),
    motivo TEXT NOT NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE INDEX visita_cambios_visita ON visita_cambios (visita_id);
CREATE INDEX visita_cambios_creado_por ON visita_cambios (creado_por);

-- Qué tiene que cumplir el trabajo para aceptarlo.
CREATE TABLE orden_criterios (
    orden_id INTEGER PRIMARY KEY REFERENCES ordenes(id) ON DELETE CASCADE,
    criterios TEXT NOT NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE INDEX orden_criterios_creado_por ON orden_criterios (creado_por);

-- Cada vez que se mira el trabajo hecho. Vale la última.
CREATE TABLE orden_recepciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    proveedor_id INTEGER NOT NULL REFERENCES proveedores(id),
    resultado TEXT NOT NULL CHECK (resultado IN ('todo', 'parte', 'rechazado')),
    comprobado TEXT NOT NULL,
    falta TEXT NOT NULL DEFAULT '',
    antes_de TEXT,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE INDEX orden_recepciones_orden ON orden_recepciones (orden_id);
CREATE INDEX orden_recepciones_proveedor ON orden_recepciones (proveedor_id);
CREATE INDEX orden_recepciones_creado_por ON orden_recepciones (creado_por);
