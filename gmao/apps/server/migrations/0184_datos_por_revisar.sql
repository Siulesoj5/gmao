-- Datos que no cuadran: quién los mira y cuáles se dan por buenos. Ver docs/ingenieria/adr/0122-datos-por-revisar.md
CREATE TABLE datos_revisados (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    -- La comprobación y el objeto que no cuadra (una orden, una máquina, un plan o un apunte, según la comprobación).
    regla TEXT NOT NULL,
    objeto_id INTEGER NOT NULL,
    responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    -- Se ha mirado y está bien así: deja de salir.
    buena INTEGER NOT NULL DEFAULT 0 CHECK (buena IN (0, 1)),
    motivo TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (organizacion_id, regla, objeto_id),
    CHECK (buena = 0 OR motivo <> '')
);
CREATE INDEX datos_revisados_responsable ON datos_revisados (responsable_id);
CREATE INDEX datos_revisados_usuario ON datos_revisados (usuario_id);
