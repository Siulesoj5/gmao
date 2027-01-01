-- Lo que se pide a otros por una no conformidad, y lo que contestan. Ver docs/ingenieria/adr/0146-pedir-a-otros.md.
CREATE TABLE no_conformidad_peticiones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    no_conformidad_id INTEGER NOT NULL REFERENCES no_conformidades(id) ON DELETE CASCADE,
    clase TEXT NOT NULL
        CHECK (clase IN ('parar', 'apartar', 'orden', 'procedimiento', 'formacion', 'compra', 'plan')),
    texto TEXT NOT NULL,
    -- La máquina que hay que parar o la de la orden.
    activo_id INTEGER REFERENCES activos(id),
    estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'hecha', 'rechazada', 'retirada')),
    respuesta TEXT NOT NULL DEFAULT '',
    -- La que se creó al contestar.
    orden_id INTEGER REFERENCES ordenes(id) ON DELETE SET NULL,
    pedida_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    pedida TEXT NOT NULL DEFAULT (datetime('now')),
    contestada_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    contestada TEXT
);
CREATE INDEX no_conformidad_peticiones_nc ON no_conformidad_peticiones (no_conformidad_id);
CREATE INDEX no_conformidad_peticiones_estado ON no_conformidad_peticiones (estado, pedida);
CREATE INDEX no_conformidad_peticiones_activo ON no_conformidad_peticiones (activo_id);
CREATE INDEX no_conformidad_peticiones_orden ON no_conformidad_peticiones (orden_id);
CREATE INDEX no_conformidad_peticiones_pedida_por ON no_conformidad_peticiones (pedida_por);
CREATE INDEX no_conformidad_peticiones_contestada_por ON no_conformidad_peticiones (contestada_por);
