-- Unidades de obra: lo que cuesta una unidad de un trabajo que se repite, descompuesto en lo que lleva.
-- Ver docs/ingenieria/adr/0110-unidades-de-obra.md.
CREATE TABLE unidades_obra (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    codigo TEXT NOT NULL COLLATE NOCASE,
    nombre TEXT NOT NULL,
    -- El símbolo de la unidad en la que se mide.
    unidad TEXT NOT NULL,
    -- Qué entra y qué no.
    alcance TEXT NOT NULL DEFAULT '',
    gama_id INTEGER REFERENCES gamas(id) ON DELETE SET NULL,
    activo INTEGER NOT NULL DEFAULT 1,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    UNIQUE (organizacion_id, codigo)
);
CREATE INDEX unidades_obra_unidad ON unidades_obra (unidad);
CREATE INDEX unidades_obra_gama ON unidades_obra (gama_id);
CREATE INDEX unidades_obra_creado_por ON unidades_obra (creado_por);

-- Lo aprobado no se cambia: se hace otra versión.
CREATE TABLE unidad_obra_versiones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    unidad_id INTEGER NOT NULL REFERENCES unidades_obra(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    estado TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'vigente', 'sustituida')),
    -- El precio por unidad, apuntado al aprobarla.
    precio REAL,
    precio_manual REAL CHECK (precio_manual IS NULL OR precio_manual >= 0),
    motivo_precio TEXT NOT NULL DEFAULT '',
    motivo TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    aprobado TEXT,
    aprobado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    UNIQUE (unidad_id, version),
    CHECK (precio_manual IS NULL OR motivo_precio <> '')
);
CREATE UNIQUE INDEX unidad_obra_versiones_borrador ON unidad_obra_versiones (unidad_id) WHERE estado = 'borrador';
CREATE UNIQUE INDEX unidad_obra_versiones_vigente ON unidad_obra_versiones (unidad_id) WHERE estado = 'vigente';
CREATE INDEX unidad_obra_versiones_creado_por ON unidad_obra_versiones (creado_por);
CREATE INDEX unidad_obra_versiones_aprobado_por ON unidad_obra_versiones (aprobado_por);

-- Lo que lleva una unidad.
CREATE TABLE unidad_obra_recursos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    version_id INTEGER NOT NULL REFERENCES unidad_obra_versiones(id) ON DELETE CASCADE,
    posicion INTEGER NOT NULL,
    clase TEXT NOT NULL CHECK (clase IN ('mano_obra', 'material', 'servicio', 'equipo', 'otro', 'unidad')),
    concepto TEXT NOT NULL DEFAULT '',
    especialidad TEXT NOT NULL DEFAULT '',
    repuesto_id INTEGER REFERENCES repuestos(id),
    componente_id INTEGER REFERENCES unidades_obra(id),
    cantidad REAL NOT NULL CHECK (cantidad > 0),
    unidad TEXT NOT NULL,
    -- Lo que se pierde o sobra, en %.
    merma REAL NOT NULL DEFAULT 0 CHECK (merma >= 0),
    -- Lo que cuesta cada `unidad`: se escribe en servicios, equipos y otros; en lo demás se apunta al aprobar.
    precio REAL CHECK (precio IS NULL OR precio >= 0)
);
CREATE INDEX unidad_obra_recursos_version ON unidad_obra_recursos (version_id);
CREATE INDEX unidad_obra_recursos_unidad ON unidad_obra_recursos (unidad);
CREATE INDEX unidad_obra_recursos_repuesto ON unidad_obra_recursos (repuesto_id);
CREATE INDEX unidad_obra_recursos_componente ON unidad_obra_recursos (componente_id);

-- Muchos trabajos se miden por superficie.
INSERT INTO unidades (codigo, nombre, simbolo, dimension, factor, desplazamiento)
SELECT 'M2', 'Metro cuadrado', 'm²', 'cantidad', NULL, 0
WHERE NOT EXISTS (SELECT 1 FROM unidades WHERE codigo = 'M2' OR simbolo = 'm²');
