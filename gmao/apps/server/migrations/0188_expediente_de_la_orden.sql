-- El expediente de una orden cerrada. Ver docs/ingenieria/adr/0126-expediente-de-la-orden.md.
-- La huella de cada apartado al cerrarla: así se sabe si algo ha cambiado después, y qué.
CREATE TABLE orden_sellos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    -- Con qué versión del expediente se calculó.
    version INTEGER NOT NULL,
    -- JSON: { "apartado": "huella SHA-256" }.
    huellas TEXT NOT NULL,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX orden_sellos_orden ON orden_sellos (orden_id);
CREATE INDEX orden_sellos_usuario ON orden_sellos (usuario_id);

-- Lo que hay que aclarar o corregir de una orden cerrada se añade: lo que se apuntó no se toca.
CREATE TABLE orden_adendas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    texto TEXT NOT NULL,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX orden_adendas_orden ON orden_adendas (orden_id);
CREATE INDEX orden_adendas_usuario ON orden_adendas (usuario_id);
