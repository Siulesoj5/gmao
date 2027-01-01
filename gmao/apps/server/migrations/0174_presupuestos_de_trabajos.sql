-- Presupuesto detallado de un trabajo, tenga ya orden o no. Ver docs/ingenieria/adr/0111-presupuestos-de-trabajos.md.
CREATE TABLE trabajo_presupuestos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    nombre TEXT NOT NULL,
    activo_id INTEGER REFERENCES activos(id) ON DELETE SET NULL,
    orden_id INTEGER REFERENCES ordenes(id) ON DELETE SET NULL,
    cancelado TEXT,
    cancelado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    cancelado_motivo TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE INDEX trabajo_presupuestos_organizacion ON trabajo_presupuestos (organizacion_id);
CREATE INDEX trabajo_presupuestos_activo ON trabajo_presupuestos (activo_id);
CREATE INDEX trabajo_presupuestos_orden ON trabajo_presupuestos (orden_id);
CREATE INDEX trabajo_presupuestos_cancelado_por ON trabajo_presupuestos (cancelado_por);
CREATE INDEX trabajo_presupuestos_creado_por ON trabajo_presupuestos (creado_por);

CREATE TABLE trabajo_presupuesto_versiones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    presupuesto_id INTEGER NOT NULL REFERENCES trabajo_presupuestos(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    estado TEXT NOT NULL DEFAULT 'borrador'
        CHECK (estado IN ('borrador', 'revision', 'aprobado', 'rechazado', 'sustituido')),
    -- En %, sobre la base que dice costes/domain/trabajos.ts.
    descuento REAL NOT NULL DEFAULT 0 CHECK (descuento BETWEEN 0 AND 100),
    indirectos REAL NOT NULL DEFAULT 0 CHECK (indirectos >= 0),
    imprevistos REAL NOT NULL DEFAULT 0 CHECK (imprevistos >= 0),
    margen REAL NOT NULL DEFAULT 0 CHECK (margen >= 0),
    impuesto REAL NOT NULL DEFAULT 0 CHECK (impuesto >= 0),
    -- Lo que cuesta, sin margen ni impuestos, apuntado al mandarlo a aprobar.
    coste REAL,
    motivo TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    -- Cuando hacen falta dos aprobaciones, la primera.
    primera_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    decidido TEXT,
    decidido_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    decision TEXT NOT NULL DEFAULT '',
    UNIQUE (presupuesto_id, version)
);
CREATE UNIQUE INDEX trabajo_presupuesto_versiones_abierta ON trabajo_presupuesto_versiones (presupuesto_id)
    WHERE estado IN ('borrador', 'revision');
CREATE UNIQUE INDEX trabajo_presupuesto_versiones_aprobada ON trabajo_presupuesto_versiones (presupuesto_id)
    WHERE estado = 'aprobado';
CREATE INDEX trabajo_presupuesto_versiones_creado_por ON trabajo_presupuesto_versiones (creado_por);
CREATE INDEX trabajo_presupuesto_versiones_primera_por ON trabajo_presupuesto_versiones (primera_por);
CREATE INDEX trabajo_presupuesto_versiones_decidido_por ON trabajo_presupuesto_versiones (decidido_por);

CREATE TABLE trabajo_presupuesto_lineas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    version_id INTEGER NOT NULL REFERENCES trabajo_presupuesto_versiones(id) ON DELETE CASCADE,
    posicion INTEGER NOT NULL,
    capitulo TEXT NOT NULL DEFAULT '',
    clase TEXT NOT NULL CHECK (clase IN ('mano_obra', 'material', 'servicio', 'equipo', 'otro', 'unidad', 'oferta')),
    concepto TEXT NOT NULL,
    -- La versión de la unidad de obra y la oferta que se usaron: si luego cambian, esta línea no.
    unidad_version_id INTEGER REFERENCES unidad_obra_versiones(id),
    oferta_id INTEGER REFERENCES ofertas(id) ON DELETE SET NULL,
    cantidad REAL NOT NULL CHECK (cantidad > 0),
    unidad TEXT NOT NULL,
    precio REAL CHECK (precio IS NULL OR precio >= 0)
);
CREATE INDEX trabajo_presupuesto_lineas_version ON trabajo_presupuesto_lineas (version_id);
CREATE INDEX trabajo_presupuesto_lineas_unidad_version ON trabajo_presupuesto_lineas (unidad_version_id);
CREATE INDEX trabajo_presupuesto_lineas_oferta ON trabajo_presupuesto_lineas (oferta_id);
