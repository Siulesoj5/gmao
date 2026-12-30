-- Cada cambio de lo que dice un plan es una versión, con quién la pide, quién la decide y desde cuándo vale.
-- Ver docs/ingenieria/adr/0070-versiones-de-plan.md. Un plan con versión 0 es nuevo y aún no lo ha aprobado nadie.
ALTER TABLE planes ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE ordenes ADD COLUMN plan_version INTEGER;

CREATE TABLE plan_versiones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plan_id INTEGER NOT NULL REFERENCES planes(id) ON DELETE CASCADE,
    -- El número que toma al empezar a valer.
    version INTEGER,
    estado TEXT NOT NULL CHECK (estado IN ('pendiente', 'aprobada', 'vigente', 'sustituida', 'rechazada', 'retirada')),
    -- Lo que dice el plan en esta versión, en JSON con los nombres de las columnas de `planes`.
    datos TEXT NOT NULL,
    cambios TEXT NOT NULL DEFAULT '',
    motivo TEXT NOT NULL DEFAULT '',
    -- El día desde el que vale; vacío, en cuanto se aprueba.
    desde TEXT,
    -- Al empezar a valer, el plan se pone en uso (los nuevos esperan parados).
    poner_en_uso INTEGER NOT NULL DEFAULT 0,
    plantilla_id INTEGER REFERENCES modelo_planes(id) ON DELETE SET NULL,
    plantilla_revision INTEGER,
    pedida_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    decidida_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    decidida TEXT,
    comentario TEXT NOT NULL DEFAULT '',
    vigente TEXT
);
CREATE INDEX plan_versiones_plan ON plan_versiones (plan_id);
-- Un plan no tiene dos cambios esperando a la vez.
CREATE UNIQUE INDEX plan_versiones_abierta ON plan_versiones (plan_id) WHERE estado IN ('pendiente', 'aprobada');
CREATE INDEX plan_versiones_desde ON plan_versiones (estado, desde);
CREATE INDEX plan_versiones_plantilla ON plan_versiones (plantilla_id);
CREATE INDEX plan_versiones_pedida ON plan_versiones (pedida_por);
CREATE INDEX plan_versiones_decidida ON plan_versiones (decidida_por);
