-- Indicadores que se hace cada organización, con una cuenta sencilla sobre cifras que ya saca el programa.
-- Ver docs/ingenieria/adr/0131-indicadores-propios.md.
CREATE TABLE indicadores_propios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL,
    para_que TEXT NOT NULL DEFAULT '',
    sentido TEXT NOT NULL CHECK (sentido IN ('sube', 'baja', 'sin')),
    decimales INTEGER NOT NULL DEFAULT 1,
    nivel TEXT NOT NULL CHECK (nivel IN ('operativo', 'tactico', 'estrategico')),
    responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    -- Si lo hay, solo esa persona publica.
    revisor_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    retirado TEXT,
    retirado_motivo TEXT NOT NULL DEFAULT ''
);
CREATE INDEX indicadores_propios_org ON indicadores_propios (organizacion_id);
CREATE INDEX indicadores_propios_responsable ON indicadores_propios (responsable_id);
CREATE INDEX indicadores_propios_revisor ON indicadores_propios (revisor_id);
CREATE INDEX indicadores_propios_usuario ON indicadores_propios (usuario_id);

-- Cada cuenta que ha tenido. Una publicada no se cambia: se publica otra.
CREATE TABLE indicador_formulas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    indicador_id INTEGER NOT NULL REFERENCES indicadores_propios(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    formula TEXT NOT NULL,
    porcentaje INTEGER NOT NULL DEFAULT 0,
    estado TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'en_revision', 'publicada')),
    motivo TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    publicada TEXT,
    publicada_por_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    UNIQUE (indicador_id, version)
);
-- Solo una sin publicar a la vez.
CREATE UNIQUE INDEX indicador_formulas_abierta ON indicador_formulas (indicador_id) WHERE estado <> 'publicada';
CREATE INDEX indicador_formulas_usuario ON indicador_formulas (usuario_id);
CREATE INDEX indicador_formulas_publicada_por ON indicador_formulas (publicada_por_id);
