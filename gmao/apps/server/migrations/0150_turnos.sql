-- Turnos de cada persona, cambios de un día y guardias. Ver docs/ingenieria/adr/0086-turnos-y-horas-libres.md.
CREATE TABLE turnos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL,
    -- Las semanas que se repiten, cada una con sus siete listas de tramos de lunes a domingo. Con una sola, es fijo.
    semanas TEXT NOT NULL CHECK (json_valid(semanas)),
    -- Minutos de descanso de cada día trabajado: están en el turno, pero no se puede contar con ellos.
    pausa_min INTEGER NOT NULL DEFAULT 0 CHECK (pausa_min BETWEEN 0 AND 240),
    -- 1: no se trabaja los días en que cierra el taller.
    festivos INTEGER NOT NULL DEFAULT 1 CHECK (festivos IN (0, 1)),
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX turnos_organizacion ON turnos (organizacion_id);

CREATE TABLE turno_personas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    turno_id INTEGER NOT NULL REFERENCES turnos(id),
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    desde TEXT NOT NULL,
    -- Último día. NULL: sigue.
    hasta TEXT CHECK (hasta >= desde),
    -- En qué semana del turno empieza, desde 0.
    semana INTEGER NOT NULL DEFAULT 0 CHECK (semana >= 0)
);
CREATE INDEX turno_personas_organizacion ON turno_personas (organizacion_id, usuario_id, desde);
CREATE INDEX turno_personas_turno ON turno_personas (turno_id);
CREATE INDEX turno_personas_usuario ON turno_personas (usuario_id);

-- Un día que no sigue su turno. Sin tramos, libra.
CREATE TABLE turno_cambios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    dia TEXT NOT NULL,
    tramos TEXT NOT NULL CHECK (json_valid(tramos)),
    nota TEXT NOT NULL DEFAULT '',
    creado_por_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (organizacion_id, usuario_id, dia)
);
CREATE INDEX turno_cambios_usuario ON turno_cambios (usuario_id);
CREATE INDEX turno_cambios_creado_por ON turno_cambios (creado_por_id);

CREATE TABLE guardias (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    desde TEXT NOT NULL,
    hasta TEXT NOT NULL CHECK (hasta >= desde),
    tipo TEXT NOT NULL CHECK (tipo IN ('presencia', 'localizable')),
    creado_por_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX guardias_organizacion ON guardias (organizacion_id, hasta);
CREATE INDEX guardias_usuario ON guardias (usuario_id);
CREATE INDEX guardias_creado_por ON guardias (creado_por_id);
