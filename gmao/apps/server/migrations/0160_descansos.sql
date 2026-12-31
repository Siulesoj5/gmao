-- Descansos entre turnos, topes de horas y veces que se llama a quien está de guardia.
-- Ver docs/ingenieria/adr/0096-descansos-y-llamadas-de-guardia.md.

-- Lo que marca el convenio. Sin fila valen los de la ley.
CREATE TABLE jornada_reglas (
    organizacion_id INTEGER PRIMARY KEY REFERENCES organizaciones(id) ON DELETE CASCADE,
    descanso_h REAL NOT NULL CHECK (descanso_h BETWEEN 0 AND 24),
    dia_h REAL NOT NULL CHECK (dia_h BETWEEN 1 AND 24),
    semana_h REAL NOT NULL CHECK (semana_h BETWEEN 1 AND 168),
    descanso_semana_h REAL NOT NULL CHECK (descanso_semana_h BETWEEN 0 AND 72),
    fuente TEXT NOT NULL DEFAULT ''
);

-- Las horas que ha trabajado de verdad quien estaba localizable o en el taller. Son las del reloj de la pared.
CREATE TABLE guardia_llamadas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guardia_id INTEGER NOT NULL REFERENCES guardias(id) ON DELETE CASCADE,
    dia TEXT NOT NULL,
    de TEXT NOT NULL,
    -- Si no es posterior a `de`, acaba al día siguiente.
    a TEXT NOT NULL,
    motivo TEXT NOT NULL,
    orden_id INTEGER REFERENCES ordenes(id) ON DELETE SET NULL,
    apuntado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX guardia_llamadas_guardia ON guardia_llamadas (guardia_id, dia);
CREATE INDEX guardia_llamadas_orden ON guardia_llamadas (orden_id);
CREATE INDEX guardia_llamadas_apuntado ON guardia_llamadas (apuntado_por);
