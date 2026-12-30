-- Plan de continuidad y simulaciones de recuperación. Ver docs/ingenieria/adr/0062-plan-de-continuidad.md.

-- Lo vieja que era la copia al restaurarla: es lo que se habría perdido (el punto de recuperación real).
ALTER TABLE copias_registro ADD COLUMN horas_copia REAL;

-- Los servicios que hay que recuperar, por orden, con sus objetivos, su responsable y a quién se avisa.
CREATE TABLE servicios_criticos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL UNIQUE,
    criticidad TEXT NOT NULL CHECK (criticidad IN ('alta', 'media', 'baja')),
    prioridad INTEGER NOT NULL CHECK (prioridad >= 1),
    -- Lo más que se puede perder (horas de datos) y tardar en recuperar (horas).
    rpo_horas REAL NOT NULL CHECK (rpo_horas > 0),
    rto_horas REAL NOT NULL CHECK (rto_horas > 0),
    responsable_id INTEGER NOT NULL REFERENCES usuarios (id),
    comunicaciones TEXT NOT NULL DEFAULT '',
    procedimiento TEXT NOT NULL DEFAULT '',
    activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
    cambiado TEXT NOT NULL,
    cambiado_por INTEGER REFERENCES usuarios (id)
);

-- Cada simulacro o ensayo de restauración, con sus pasos y lo real frente a los objetivos de entonces.
-- No se cambia ni se borra.
CREATE TABLE simulaciones_recuperacion (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    servicio_id INTEGER NOT NULL REFERENCES servicios_criticos (id),
    tipo TEXT NOT NULL CHECK (tipo IN ('simulacro', 'ensayo_restauracion')),
    copia_registro_id INTEGER UNIQUE REFERENCES copias_registro (id),
    inicio TEXT NOT NULL,
    fin TEXT NOT NULL CHECK (fin >= inicio),
    perdida_horas REAL NOT NULL CHECK (perdida_horas >= 0),
    duracion_horas REAL NOT NULL CHECK (duracion_horas >= 0),
    rpo_horas REAL NOT NULL,
    rto_horas REAL NOT NULL,
    datos_utilizables INTEGER NOT NULL CHECK (datos_utilizables IN (0, 1)),
    pasos TEXT NOT NULL DEFAULT '[]',
    resultado TEXT NOT NULL CHECK (resultado IN ('cumple', 'no_cumple')),
    incumple TEXT NOT NULL DEFAULT '',
    conclusiones TEXT NOT NULL DEFAULT '',
    registrada TEXT NOT NULL,
    registrada_por INTEGER REFERENCES usuarios (id)
);
CREATE INDEX simulaciones_servicio ON simulaciones_recuperacion (servicio_id, id);

CREATE TRIGGER simulaciones_no_se_cambian BEFORE UPDATE ON simulaciones_recuperacion
BEGIN
    SELECT RAISE(ABORT, 'Las simulaciones de recuperación no se cambian');
END;
CREATE TRIGGER simulaciones_no_se_borran BEFORE DELETE ON simulaciones_recuperacion
BEGIN
    SELECT RAISE(ABORT, 'Las simulaciones de recuperación no se borran');
END;
