-- Avisos a medias, etiquetas de las órdenes y búsquedas guardadas. Ver docs/ingenieria/adr/0098-borradores-etiquetas-y-busquedas.md.
CREATE TABLE aviso_borradores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    activo_id INTEGER REFERENCES activos(id) ON DELETE SET NULL,
    -- Lo escrito en el formulario, en JSON.
    escrito TEXT NOT NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    cambiado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX aviso_borradores_usuario ON aviso_borradores (usuario_id, organizacion_id);
CREATE INDEX aviso_borradores_org ON aviso_borradores (organizacion_id);
CREATE INDEX aviso_borradores_activo ON aviso_borradores (activo_id);

CREATE TABLE etiquetas_orden (
    codigo TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    activo INTEGER NOT NULL DEFAULT 1
);
INSERT INTO etiquetas_orden (codigo, nombre) VALUES
    ('REP', 'Se repite'),
    ('GAR', 'Garantía'),
    ('REG', 'Obligatorio por ley'),
    ('CAL', 'Calidad'),
    ('SEG', 'Seguridad'),
    ('AMB', 'Medio ambiente');

CREATE TABLE orden_etiquetas (
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    etiqueta TEXT NOT NULL REFERENCES etiquetas_orden(codigo),
    puesta_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    puesta TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (orden_id, etiqueta)
) WITHOUT ROWID;
CREATE INDEX orden_etiquetas_etiqueta ON orden_etiquetas (etiqueta);
CREATE INDEX orden_etiquetas_puesta_por ON orden_etiquetas (puesta_por);

CREATE TABLE busquedas_guardadas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL,
    -- Los filtros de la lista de órdenes, como van en la dirección.
    consulta TEXT NOT NULL,
    -- Vacío: solo quien la guardó. 'todos' o el nombre de un rol: quien lo tenga en la organización.
    para TEXT NOT NULL DEFAULT '',
    creada TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX busquedas_guardadas_usuario ON busquedas_guardadas (usuario_id);
CREATE INDEX busquedas_guardadas_org ON busquedas_guardadas (organizacion_id);
