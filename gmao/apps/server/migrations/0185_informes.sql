-- Informes con plantilla, comentarios y visto bueno. Ver docs/ingenieria/adr/0123-informes.md
CREATE TABLE informe_plantillas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    nombre TEXT NOT NULL,
    periodo TEXT NOT NULL CHECK (periodo IN ('dia', 'semana', 'mes', 'trimestre', 'anio')),
    -- Los apartados, en su orden.
    apartados TEXT NOT NULL CHECK (json_valid(apartados)),
    introduccion TEXT NOT NULL DEFAULT '',
    -- Se prepara sola al acabar cada periodo.
    sola INTEGER NOT NULL DEFAULT 0 CHECK (sola IN (0, 1)),
    sola_desde TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    activa INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0, 1)),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX informe_plantillas_nombre ON informe_plantillas (organizacion_id, nombre COLLATE NOCASE);
CREATE INDEX informe_plantillas_creado_por ON informe_plantillas (creado_por);

-- A quién se avisa cuando el informe está aprobado.
CREATE TABLE informe_destinatarios (
    plantilla_id INTEGER NOT NULL REFERENCES informe_plantillas(id) ON DELETE CASCADE,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    PRIMARY KEY (plantilla_id, usuario_id)
) WITHOUT ROWID;
CREATE INDEX informe_destinatarios_usuario ON informe_destinatarios (usuario_id);

-- Las cifras se guardan al prepararlo y no cambian. Rectificar hace otra revisión.
CREATE TABLE informes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    plantilla_id INTEGER NOT NULL REFERENCES informe_plantillas(id),
    plantilla_version INTEGER NOT NULL,
    nombre TEXT NOT NULL,
    desde TEXT NOT NULL,
    hasta TEXT NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1,
    motivo TEXT NOT NULL DEFAULT '',
    estado TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'revision', 'aprobado', 'sustituido')),
    introduccion TEXT NOT NULL DEFAULT '',
    apartados TEXT NOT NULL CHECK (json_valid(apartados)),
    conclusiones TEXT NOT NULL DEFAULT '',
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    aprobado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    aprobado TEXT,
    UNIQUE (plantilla_id, desde, revision)
);
CREATE INDEX informes_organizacion ON informes (organizacion_id, hasta);
CREATE INDEX informes_creado_por ON informes (creado_por);
CREATE INDEX informes_aprobado_por ON informes (aprobado_por);

CREATE TABLE informe_comentarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    informe_id INTEGER NOT NULL REFERENCES informes(id) ON DELETE CASCADE,
    apartado TEXT NOT NULL,
    texto TEXT NOT NULL,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX informe_comentarios_informe ON informe_comentarios (informe_id);
CREATE INDEX informe_comentarios_usuario ON informe_comentarios (usuario_id);
