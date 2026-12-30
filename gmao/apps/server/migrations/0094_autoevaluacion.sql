-- Autoevaluación: cómo de bien trabaja la organización, y qué reconocen los de fuera. Ver docs/ingenieria/adr/0078-autoevaluacion.md.

-- Con qué se mira. Cada cambio de un modelo es otra versión, y lo ya hecho se queda con la suya.
CREATE TABLE excelencia_modelos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    nombre TEXT NOT NULL,
    numero INTEGER NOT NULL,
    -- {como: [texto], resultados: [texto], criterios: [{codigo, nombre, guia, peso, tipo}]}
    modelo TEXT NOT NULL CHECK (json_valid(modelo)),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (organizacion_id, nombre, numero)
);
CREATE INDEX excelencia_modelos_creado_por ON excelencia_modelos (creado_por);

CREATE TABLE autoevaluaciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    titulo TEXT NOT NULL,
    alcance TEXT NOT NULL DEFAULT '',
    -- NULL: el que trae el programa.
    modelo_id INTEGER REFERENCES excelencia_modelos(id),
    fecha_limite TEXT,
    responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    -- abierta: cada uno puntúa por su lado. consenso: se ven todas y se acuerda una.
    estado TEXT NOT NULL DEFAULT 'abierta' CHECK (estado IN ('abierta', 'consenso', 'cerrada', 'descartada')),
    cerrada TEXT,
    cerrada_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX autoevaluaciones_org ON autoevaluaciones (organizacion_id, estado);
CREATE INDEX autoevaluaciones_modelo ON autoevaluaciones (modelo_id);
CREATE INDEX autoevaluaciones_responsable ON autoevaluaciones (responsable_id);
CREATE INDEX autoevaluaciones_cerrada_por ON autoevaluaciones (cerrada_por);
CREATE INDEX autoevaluaciones_creado_por ON autoevaluaciones (creado_por);

CREATE TABLE autoevaluacion_notas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    autoevaluacion_id INTEGER NOT NULL REFERENCES autoevaluaciones(id) ON DELETE CASCADE,
    criterio TEXT NOT NULL,
    -- 1: la acordada entre todos. 0: la de una persona.
    consenso INTEGER NOT NULL DEFAULT 0 CHECK (consenso IN (0, 1)),
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    -- Una por pregunta, de 0 a 100.
    puntos TEXT NOT NULL CHECK (json_valid(puntos)),
    evidencias TEXT NOT NULL DEFAULT '',
    fuertes TEXT NOT NULL DEFAULT '',
    mejorar TEXT NOT NULL DEFAULT '',
    actualizada TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX autoevaluacion_notas_persona ON autoevaluacion_notas (autoevaluacion_id, criterio, usuario_id)
    WHERE consenso = 0;
CREATE UNIQUE INDEX autoevaluacion_notas_consenso ON autoevaluacion_notas (autoevaluacion_id, criterio) WHERE consenso = 1;
CREATE INDEX autoevaluacion_notas_de ON autoevaluacion_notas (autoevaluacion_id);
CREATE INDEX autoevaluacion_notas_usuario ON autoevaluacion_notas (usuario_id);

-- Lo que han dicho los de fuera: auditorías de certificación, sellos y premios.
CREATE TABLE reconocimientos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    tipo TEXT NOT NULL CHECK (tipo IN ('evaluacion', 'reconocimiento')),
    titulo TEXT NOT NULL,
    entidad TEXT NOT NULL,
    fecha TEXT NOT NULL,
    valido_hasta TEXT,
    resultado TEXT NOT NULL DEFAULT '',
    documento_id INTEGER REFERENCES documentos(id) ON DELETE SET NULL,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX reconocimientos_org ON reconocimientos (organizacion_id, fecha);
CREATE INDEX reconocimientos_documento ON reconocimientos (documento_id);
CREATE INDEX reconocimientos_creado_por ON reconocimientos (creado_por);

ALTER TABLE acciones ADD COLUMN autoevaluacion_id INTEGER REFERENCES autoevaluaciones(id) ON DELETE CASCADE;
CREATE INDEX acciones_autoevaluacion ON acciones (autoevaluacion_id);
