-- Aparatos de medida, uno a uno, y lo que se comprueba en ellos. Ver docs/ingenieria/adr/0054-aparatos-de-medida.md.
CREATE TABLE instrumentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    codigo TEXT NOT NULL,
    nombre TEXT NOT NULL,
    -- El artículo del almacén del que es una unidad, si lo hay.
    repuesto_id INTEGER REFERENCES repuestos(id) ON DELETE SET NULL,
    numero_serie TEXT NOT NULL DEFAULT '',
    magnitud TEXT NOT NULL REFERENCES magnitudes(codigo),
    es_patron INTEGER NOT NULL DEFAULT 0 CHECK (es_patron IN (0, 1)),
    clase TEXT NOT NULL DEFAULT '',
    rango_min REAL,
    rango_max REAL,
    resolucion REAL,
    -- Error máximo permitido, en la unidad de su magnitud.
    error_maximo REAL NOT NULL CHECK (error_maximo > 0),
    incertidumbre_maxima REAL,
    -- simple: solo cuenta el error. guarda: el error más la incertidumbre.
    regla TEXT NOT NULL DEFAULT 'simple' CHECK (regla IN ('simple', 'guarda')),
    cada_meses INTEGER NOT NULL CHECK (cada_meses BETWEEN 1 AND 120),
    cada_motivo TEXT NOT NULL,
    ubicacion_id INTEGER REFERENCES ubicaciones(id) ON DELETE SET NULL,
    custodio_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    estado TEXT NOT NULL DEFAULT 'en_uso' CHECK (estado IN ('en_uso', 'fuera_servicio', 'retirado')),
    estado_motivo TEXT NOT NULL DEFAULT '',
    -- Para qué no vale aunque esté bien.
    restriccion TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (organizacion_id, codigo)
);
CREATE INDEX instrumentos_repuesto ON instrumentos (repuesto_id);
CREATE INDEX instrumentos_magnitud ON instrumentos (magnitud);
CREATE INDEX instrumentos_ubicacion ON instrumentos (ubicacion_id);
CREATE INDEX instrumentos_custodio ON instrumentos (custodio_id);

CREATE TABLE instrumento_actuaciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    instrumento_id INTEGER NOT NULL REFERENCES instrumentos(id) ON DELETE CASCADE,
    tipo TEXT NOT NULL CHECK (tipo IN ('calibracion', 'verificacion', 'ajuste')),
    fecha TEXT NOT NULL,
    -- NULL: se ha hecho en casa.
    proveedor_id INTEGER REFERENCES proveedores(id),
    metodo TEXT NOT NULL DEFAULT '',
    condiciones TEXT NOT NULL DEFAULT '',
    patron_id INTEGER REFERENCES instrumentos(id),
    certificado TEXT NOT NULL DEFAULT '',
    -- Con qué límites se decidió: cambiar luego la ficha no cambia lo ya decidido.
    error_maximo REAL NOT NULL,
    regla TEXT NOT NULL,
    -- Cómo llegó el aparato y cómo se fue. Son distintos si se ajustó.
    resultado_antes TEXT CHECK (resultado_antes IN ('conforme', 'no_conforme', 'indeterminado')),
    resultado TEXT CHECK (resultado IN ('conforme', 'no_conforme', 'indeterminado')),
    vence TEXT,
    nota TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    anulada TEXT,
    anulada_motivo TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX instrumento_actuaciones_instrumento ON instrumento_actuaciones (instrumento_id, fecha);
CREATE INDEX instrumento_actuaciones_proveedor ON instrumento_actuaciones (proveedor_id);
CREATE INDEX instrumento_actuaciones_patron ON instrumento_actuaciones (patron_id);
CREATE INDEX instrumento_actuaciones_usuario ON instrumento_actuaciones (usuario_id);

CREATE TABLE instrumento_resultados (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actuacion_id INTEGER NOT NULL REFERENCES instrumento_actuaciones(id) ON DELETE CASCADE,
    momento TEXT NOT NULL CHECK (momento IN ('antes', 'despues')),
    referencia REAL NOT NULL,
    indicacion REAL NOT NULL,
    -- Incertidumbre expandida (U) y su factor de cobertura (k).
    incertidumbre REAL,
    factor_k REAL
);
CREATE INDEX instrumento_resultados_actuacion ON instrumento_resultados (actuacion_id);

ALTER TABLE lecturas ADD COLUMN instrumento_id INTEGER REFERENCES instrumentos(id) ON DELETE SET NULL;
CREATE INDEX lecturas_instrumento ON lecturas (instrumento_id, fecha);

-- Las medidas tomadas con un aparato que luego se vio que medía mal: se miran una a una.
CREATE TABLE instrumento_impactos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actuacion_id INTEGER NOT NULL REFERENCES instrumento_actuaciones(id) ON DELETE CASCADE,
    lectura_id INTEGER NOT NULL REFERENCES lecturas(id) ON DELETE CASCADE,
    -- NULL: sin mirar todavía.
    evaluacion TEXT CHECK (evaluacion IN ('vale', 'repetir', 'no_vale')),
    nota TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    evaluada TEXT,
    UNIQUE (actuacion_id, lectura_id)
);
CREATE INDEX instrumento_impactos_lectura ON instrumento_impactos (lectura_id);
CREATE INDEX instrumento_impactos_usuario ON instrumento_impactos (usuario_id);

ALTER TABLE no_conformidades ADD COLUMN instrumento_id INTEGER REFERENCES instrumentos(id);
CREATE INDEX no_conformidades_instrumento ON no_conformidades (instrumento_id);
