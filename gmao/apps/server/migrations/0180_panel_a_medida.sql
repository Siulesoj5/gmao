-- Los paneles que una organización prepara para los suyos, para todos o para un perfil. Cada cambio es una versión
-- nueva y solo se ve la publicada.
CREATE TABLE panel_plantillas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL,
    -- '' para todos los perfiles.
    perfil TEXT NOT NULL DEFAULT '',
    -- El número de la versión que se ve. Vacío: no se ve ninguna.
    publicada INTEGER,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX panel_plantillas_organizacion ON panel_plantillas (organizacion_id);
CREATE UNIQUE INDEX panel_plantillas_una ON panel_plantillas (organizacion_id, perfil) WHERE publicada IS NOT NULL;
CREATE INDEX panel_plantillas_creado_por ON panel_plantillas (creado_por);

CREATE TABLE panel_plantilla_versiones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plantilla_id INTEGER NOT NULL REFERENCES panel_plantillas(id) ON DELETE CASCADE,
    numero INTEGER NOT NULL,
    -- [{bloque, tamano, fijo}], en orden.
    bloques TEXT NOT NULL,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (plantilla_id, numero)
);
CREATE INDEX panel_plantilla_versiones_creado_por ON panel_plantilla_versiones (creado_por);

-- Los paneles propios de cada persona. Con ninguno elegido ve el de su organización.
CREATE TABLE panel_vistas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL,
    bloques TEXT NOT NULL,
    elegida INTEGER NOT NULL DEFAULT 0,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX panel_vistas_usuario ON panel_vistas (usuario_id, organizacion_id);
CREATE INDEX panel_vistas_organizacion ON panel_vistas (organizacion_id);
CREATE UNIQUE INDEX panel_vistas_elegida ON panel_vistas (usuario_id, organizacion_id) WHERE elegida = 1;
