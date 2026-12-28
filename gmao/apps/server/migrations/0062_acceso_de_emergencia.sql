-- Acceso de emergencia: personas designadas que, si no hay nadie que administre, amplían sus permisos unas horas.
-- Ver docs/ingenieria/adr/0022-acceso-de-emergencia.md.

CREATE TABLE personas_emergencia (
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    designada_por INTEGER REFERENCES usuarios(id),
    creada TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (organizacion_id, usuario_id)
) WITHOUT ROWID;
CREATE INDEX personas_emergencia_usuario ON personas_emergencia (usuario_id);

-- `terminado`: cuándo se cerró antes de `hasta`. `justificado` y `nota`: lo que dice quien lo revisa después.
CREATE TABLE accesos_emergencia (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
    motivo TEXT NOT NULL,
    desde TEXT NOT NULL,
    hasta TEXT NOT NULL,
    terminado TEXT,
    terminado_por INTEGER REFERENCES usuarios(id),
    revisado TEXT,
    revisado_por INTEGER REFERENCES usuarios(id),
    justificado INTEGER,
    nota TEXT NOT NULL DEFAULT ''
);
CREATE INDEX accesos_emergencia_organizacion ON accesos_emergencia (organizacion_id, id);
-- Cada persona solo puede tener uno sin revisar en cada organización: no se encadenan.
CREATE UNIQUE INDEX accesos_emergencia_sin_revisar ON accesos_emergencia (usuario_id, organizacion_id)
    WHERE revisado IS NULL;
