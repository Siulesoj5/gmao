-- Cuánto importa un repuesto en cada máquina en la que va. Cada vez que se mira se guarda otra fila: vale la última
-- aprobada, y las anteriores quedan como estaban.
CREATE TABLE repuesto_importancias (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repuesto_id INTEGER NOT NULL REFERENCES repuestos(id) ON DELETE CASCADE,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    si_falla TEXT NOT NULL CHECK (si_falla IN ('para', 'peor', 'sigue')),
    peligro INTEGER NOT NULL DEFAULT 0 CHECK (peligro IN (0, 1)),
    apano INTEGER NOT NULL DEFAULT 0 CHECK (apano IN (0, 1)),
    plazo TEXT NOT NULL CHECK (plazo IN ('dias', 'semanas', 'meses')),
    -- La importancia que tenía la máquina ese día.
    maquina TEXT NOT NULL CHECK (maquina IN ('A', 'B', 'C')),
    nivel TEXT NOT NULL CHECK (nivel IN ('alta', 'media', 'baja')),
    porque TEXT NOT NULL DEFAULT '',
    estado TEXT NOT NULL CHECK (estado IN ('propuesta', 'vale', 'rechazada')),
    revisar TEXT,
    usuario_id INTEGER REFERENCES usuarios(id),
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    decidido_por INTEGER REFERENCES usuarios(id),
    decidido TEXT,
    motivo TEXT NOT NULL DEFAULT ''
);
CREATE INDEX repuesto_importancias_repuesto ON repuesto_importancias (repuesto_id, activo_id, estado);
CREATE INDEX repuesto_importancias_activo ON repuesto_importancias (activo_id);
CREATE INDEX repuesto_importancias_usuario ON repuesto_importancias (usuario_id);
CREATE INDEX repuesto_importancias_decidido ON repuesto_importancias (decidido_por);
