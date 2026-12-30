-- Revisar y firmar los archivos de calidad, y lo que se pide en cada fase de un proyecto de mejora.
-- Ver docs/ingenieria/adr/0084-firmas-y-entregas.md.
CREATE TABLE adjunto_firmas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    adjunto_id INTEGER NOT NULL REFERENCES adjuntos(id) ON DELETE CASCADE,
    resultado TEXT NOT NULL CHECK (resultado IN ('vale', 'no_vale')),
    nota TEXT NOT NULL DEFAULT '',
    -- La huella SHA-256 del archivo que se ha revisado.
    huella TEXT NOT NULL,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX adjunto_firmas_adjunto ON adjunto_firmas (adjunto_id);
CREATE INDEX adjunto_firmas_usuario ON adjunto_firmas (usuario_id);

-- Lo que la organización pide, además de lo que pide el programa, para dar por acabada una fase.
CREATE TABLE proyecto_requisitos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    fase TEXT NOT NULL,
    texto TEXT NOT NULL,
    -- No se borra: los proyectos que ya lo tenían hecho lo siguen enseñando.
    quitado TEXT,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX proyecto_requisitos_org ON proyecto_requisitos (organizacion_id, fase);
CREATE INDEX proyecto_requisitos_creado_por ON proyecto_requisitos (creado_por);

CREATE TABLE proyecto_entregas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    proyecto_id INTEGER NOT NULL REFERENCES proyectos_mejora(id) ON DELETE CASCADE,
    requisito_id INTEGER NOT NULL REFERENCES proyecto_requisitos(id),
    vuelta INTEGER NOT NULL,
    nota TEXT NOT NULL,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (proyecto_id, requisito_id, vuelta)
);
CREATE INDEX proyecto_entregas_requisito ON proyecto_entregas (requisito_id);
CREATE INDEX proyecto_entregas_usuario ON proyecto_entregas (usuario_id);
