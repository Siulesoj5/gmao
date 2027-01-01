-- Los programas que lleva una máquina (autómata, pantalla, variador) y cada versión que ha tenido. Solo se guarda la
-- copia: desde aquí no se carga nada en la máquina.
CREATE TABLE activo_programas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    tipo TEXT NOT NULL CHECK (tipo IN ('automata', 'pantalla', 'variador', 'robot', 'control_numerico', 'otro')),
    nombre TEXT NOT NULL,
    referencia TEXT NOT NULL DEFAULT '',
    herramienta TEXT NOT NULL DEFAULT '',
    acceso TEXT NOT NULL DEFAULT '',
    retirado TEXT
);
CREATE INDEX activo_programas_activo ON activo_programas (activo_id);

CREATE TABLE activo_programa_versiones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    programa_id INTEGER NOT NULL REFERENCES activo_programas(id) ON DELETE CASCADE,
    version TEXT NOT NULL,
    firmware TEXT NOT NULL DEFAULT '',
    fecha TEXT NOT NULL,
    motivo TEXT NOT NULL DEFAULT '',
    adjunto_id INTEGER REFERENCES adjuntos(id) ON DELETE SET NULL,
    huella TEXT,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (programa_id, version)
);
CREATE INDEX activo_programa_versiones_adjunto ON activo_programa_versiones (adjunto_id);
CREATE INDEX activo_programa_versiones_creado_por ON activo_programa_versiones (creado_por);

-- Cuánto trabaja la máquina, en qué sitio y qué energías tiene.
CREATE TABLE activo_condiciones (
    activo_id INTEGER PRIMARY KEY REFERENCES activos(id) ON DELETE CASCADE,
    regimen TEXT NOT NULL DEFAULT '' CHECK (regimen IN ('', 'continuo', 'turnos', 'jornada', 'ratos', 'reserva')),
    horas_dia REAL CHECK (horas_dia BETWEEN 0 AND 24),
    dias_semana INTEGER CHECK (dias_semana BETWEEN 0 AND 7),
    ambiente TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(ambiente)),
    energias TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(energias)),
    acceso TEXT NOT NULL DEFAULT '',
    cambiado TEXT NOT NULL,
    cambiado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE INDEX activo_condiciones_cambiado_por ON activo_condiciones (cambiado_por);
