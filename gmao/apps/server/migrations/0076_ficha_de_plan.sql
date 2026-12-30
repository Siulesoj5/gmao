-- Cuándo toca un plan, por qué se hace y si se cumple. Ver docs/ingenieria/adr/0039-cuando-toca-un-plan.md.
-- Además de por fecha, también cada estas horas de uso: toca con lo que llegue antes.
ALTER TABLE planes ADD COLUMN cada_horas REAL;
-- 1: cuenta desde la fecha que tocaba, no desde el día en que se hizo.
ALTER TABLE planes ADD COLUMN fija INTEGER NOT NULL DEFAULT 0;
-- El día del mes en que cae uno de fecha fija, para volver al 31 después de un mes más corto.
ALTER TABLE planes ADD COLUMN dia_mes INTEGER;
ALTER TABLE planes ADD COLUMN antelacion_dias INTEGER NOT NULL DEFAULT 0;
ALTER TABLE planes ADD COLUMN margen_dias INTEGER NOT NULL DEFAULT 0;
ALTER TABLE planes ADD COLUMN aplazado_a TEXT;
ALTER TABLE planes ADD COLUMN origen TEXT NOT NULL DEFAULT '';
ALTER TABLE planes ADD COLUMN evita TEXT NOT NULL DEFAULT '';

CREATE TABLE plan_cambios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plan_id INTEGER NOT NULL REFERENCES planes(id) ON DELETE CASCADE,
    que TEXT NOT NULL CHECK (que IN ('creado', 'cambiado', 'parado', 'en_uso', 'aplazado', 'saltado')),
    detalle TEXT NOT NULL DEFAULT '',
    motivo TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX plan_cambios_plan ON plan_cambios (plan_id);

-- El día que tocaba y el último en que valía hacerla, tal como estaban al crearla.
ALTER TABLE ordenes ADD COLUMN plan_toca TEXT;
ALTER TABLE ordenes ADD COLUMN plan_limite TEXT;
