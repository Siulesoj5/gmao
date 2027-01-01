-- Lo apuntado se corrige diciendo por qué, y queda lo que ponía antes.
CREATE TABLE correcciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    tipo TEXT NOT NULL CHECK (tipo IN ('horas', 'medida', 'produccion')),
    orden_id INTEGER REFERENCES ordenes(id) ON DELETE CASCADE,
    punto_id INTEGER REFERENCES puntos_medida(id) ON DELETE CASCADE,
    -- De quién eran las horas.
    persona_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    antes TEXT NOT NULL,
    -- NULL: se quitó.
    despues TEXT,
    motivo TEXT NOT NULL,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX correcciones_activo ON correcciones (activo_id);
CREATE INDEX correcciones_orden ON correcciones (orden_id);
CREATE INDEX correcciones_punto ON correcciones (punto_id);
CREATE INDEX correcciones_persona ON correcciones (persona_id);
CREATE INDEX correcciones_usuario ON correcciones (usuario_id);

-- Quién ha dado por buenas unas horas. Nunca quien las hizo.
ALTER TABLE orden_partes ADD COLUMN aprobado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE orden_partes ADD COLUMN aprobado TEXT;
CREATE INDEX orden_partes_aprobado_por ON orden_partes (aprobado_por);
