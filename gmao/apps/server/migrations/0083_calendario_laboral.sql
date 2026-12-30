-- Horario del taller y días especiales. Ver docs/ingenieria/adr/0056-calendario-laboral.md.

-- Cada cambio es una versión nueva. Vale la última de la organización o, si no tiene, la de la de arriba.
CREATE TABLE calendarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    zona TEXT NOT NULL DEFAULT 'Europe/Madrid' CHECK (zona IN ('Europe/Madrid', 'Atlantic/Canary')),
    -- Siete listas de tramos, de lunes a domingo: [[{"de":"08:00","a":"16:00"}], …].
    semana TEXT NOT NULL CHECK (json_valid(semana)),
    -- Días que no siguen la semana: [{"desde","hasta","nombre","tramos"}]. Sin tramos, cerrado.
    dias TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(dias)),
    motivo TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX calendarios_organizacion ON calendarios (organizacion_id, id);
CREATE INDEX calendarios_usuario ON calendarios (usuario_id);

-- 1: el plazo solo cuenta el horario del taller. 0: horas seguidas, como hasta ahora.
ALTER TABLE politica_plazos ADD COLUMN laboral INTEGER NOT NULL DEFAULT 0;
-- Con qué horario se calculó. Vacío: horas seguidas.
ALTER TABLE orden_plazos ADD COLUMN calendario_id INTEGER REFERENCES calendarios(id) ON DELETE SET NULL;
CREATE INDEX orden_plazos_calendario ON orden_plazos (calendario_id);
