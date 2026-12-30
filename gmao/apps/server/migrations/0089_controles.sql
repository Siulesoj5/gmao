-- Planes de control y controles: qué se mide, qué se acepta y qué se decide. Ver docs/ingenieria/adr/0072-controles.md.
CREATE TABLE control_planes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    nombre TEXT NOT NULL,
    para TEXT NOT NULL CHECK (para IN ('trabajo', 'recepcion')),
    -- A qué se aplica. Los que van vacíos no limitan.
    activo_id INTEGER REFERENCES activos(id) ON DELETE CASCADE,
    clase_id INTEGER REFERENCES tax_clases(id) ON DELETE CASCADE,
    tipo_orden TEXT CHECK (tipo_orden IN ('correctiva', 'preventiva', 'mejora')),
    repuesto_id INTEGER REFERENCES repuestos(id) ON DELETE CASCADE,
    retirado INTEGER NOT NULL DEFAULT 0 CHECK (retirado IN (0, 1)),
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX control_planes_org ON control_planes (organizacion_id, para, retirado);
CREATE INDEX control_planes_activo ON control_planes (activo_id);
CREATE INDEX control_planes_clase ON control_planes (clase_id);
CREATE INDEX control_planes_repuesto ON control_planes (repuesto_id);

CREATE TABLE control_plan_versiones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plan_id INTEGER NOT NULL REFERENCES control_planes(id) ON DELETE CASCADE,
    numero INTEGER NOT NULL,
    estado TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'vigente', 'sustituida')),
    instrucciones TEXT NOT NULL DEFAULT '',
    -- [{clave, nombre, tipo, critica, metodo, magnitud, unidad, nominal, min, max, min_incluido, max_incluido, regla,
    --   exige_aparato, opciones, buenas}]
    caracteristicas TEXT NOT NULL CHECK (json_valid(caracteristicas)),
    -- {modo: 'todo' | 'fija' | 'tabla', filas: [{hasta, n, ac}]}
    muestreo TEXT NOT NULL CHECK (json_valid(muestreo)),
    -- Sin él no se termina la orden ni se acepta el material.
    obligatorio INTEGER NOT NULL DEFAULT 0 CHECK (obligatorio IN (0, 1)),
    -- Aunque salga bien, lo da por bueno otra persona.
    visto_bueno INTEGER NOT NULL DEFAULT 0 CHECK (visto_bueno IN (0, 1)),
    preparada_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    aprobada_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    aprobada TEXT,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (plan_id, numero)
);
CREATE UNIQUE INDEX control_plan_versiones_vigente ON control_plan_versiones (plan_id) WHERE estado = 'vigente';
CREATE UNIQUE INDEX control_plan_versiones_borrador ON control_plan_versiones (plan_id) WHERE estado = 'borrador';
CREATE INDEX control_plan_versiones_preparada ON control_plan_versiones (preparada_por);
CREATE INDEX control_plan_versiones_aprobada ON control_plan_versiones (aprobada_por);

CREATE TABLE controles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    plan_id INTEGER NOT NULL REFERENCES control_planes(id),
    -- La versión con la que se empezó: no cambia aunque el plan cambie después.
    version_id INTEGER NOT NULL REFERENCES control_plan_versiones(id),
    orden_id INTEGER REFERENCES ordenes(id) ON DELETE CASCADE,
    revision_id INTEGER REFERENCES revisiones_entrada(id) ON DELETE CASCADE,
    -- Cuántos hay, cuáles se miran (salidos al azar) y cuántos malos se admiten.
    cantidad REAL NOT NULL CHECK (cantidad > 0),
    piezas TEXT NOT NULL CHECK (json_valid(piezas)),
    admite INTEGER NOT NULL DEFAULT 0,
    semilla INTEGER NOT NULL,
    lote TEXT NOT NULL DEFAULT '',
    repite_id INTEGER REFERENCES controles(id),
    repite_motivo TEXT NOT NULL DEFAULT '',
    estado TEXT NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'por_decidir', 'decidido', 'anulado')),
    resultado TEXT CHECK (resultado IN ('conforme', 'no_conforme', 'indeterminado')),
    inspector_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    terminado TEXT,
    decision TEXT CHECK (decision IN ('aceptado', 'parcial', 'concesion', 'rechazado')),
    aceptada REAL,
    motivo TEXT NOT NULL DEFAULT '',
    decidido_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    decidido TEXT,
    no_conformidad_id INTEGER REFERENCES no_conformidades(id) ON DELETE SET NULL,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    CHECK ((orden_id IS NULL) <> (revision_id IS NULL))
);
CREATE INDEX controles_org ON controles (organizacion_id, estado);
CREATE INDEX controles_plan ON controles (plan_id);
CREATE INDEX controles_version ON controles (version_id);
CREATE INDEX controles_orden ON controles (orden_id);
CREATE INDEX controles_revision ON controles (revision_id);
CREATE INDEX controles_repite ON controles (repite_id);
CREATE INDEX controles_inspector ON controles (inspector_id);
CREATE INDEX controles_decidido_por ON controles (decidido_por);
CREATE INDEX controles_creado_por ON controles (creado_por);
CREATE INDEX controles_nc ON controles (no_conformidad_id);

-- Lo que se midió. No se cambia: una corrección es otra fila que sustituye a la anterior y dice por qué.
CREATE TABLE control_medidas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    control_id INTEGER NOT NULL REFERENCES controles(id) ON DELETE CASCADE,
    pieza INTEGER NOT NULL,
    clave TEXT NOT NULL,
    valor REAL,
    texto TEXT NOT NULL DEFAULT '',
    incertidumbre REAL,
    instrumento_id INTEGER REFERENCES instrumentos(id),
    resultado TEXT NOT NULL CHECK (resultado IN ('conforme', 'no_conforme', 'indeterminado')),
    sustituye_a INTEGER UNIQUE REFERENCES control_medidas(id),
    motivo TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX control_medidas_primera ON control_medidas (control_id, pieza, clave) WHERE sustituye_a IS NULL;
CREATE INDEX control_medidas_control ON control_medidas (control_id);
CREATE INDEX control_medidas_instrumento ON control_medidas (instrumento_id);
CREATE INDEX control_medidas_usuario ON control_medidas (usuario_id);
