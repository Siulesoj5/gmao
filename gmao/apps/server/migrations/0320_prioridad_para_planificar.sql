-- Con qué prioridad se planifica una orden cuando no es la suya, y por qué. La suya y sus plazos no cambian.
CREATE TABLE motivos_planificar (
    codigo TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    activo INTEGER NOT NULL DEFAULT 1
);
INSERT INTO motivos_planificar (codigo, nombre) VALUES
    ('PRO', 'Lo pide producción'),
    ('SEG', 'Por seguridad'),
    ('JUN', 'Se aprovecha otro trabajo'),
    ('CLI', 'Lo pide un cliente'),
    ('ESP', 'Puede esperar');

-- Cada cambio. Vale el último; sin prioridad, vuelve a la de la orden.
CREATE TABLE orden_turnos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    prioridad INTEGER CHECK (prioridad BETWEEN 1 AND 4),
    motivo TEXT REFERENCES motivos_planificar(codigo) ON UPDATE CASCADE,
    nota TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    CHECK (prioridad IS NULL OR motivo IS NOT NULL)
);
CREATE INDEX orden_turnos_orden ON orden_turnos (orden_id, id);
CREATE INDEX orden_turnos_motivo ON orden_turnos (motivo);
CREATE INDEX orden_turnos_usuario ON orden_turnos (usuario_id);
