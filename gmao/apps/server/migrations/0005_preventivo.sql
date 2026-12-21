-- Planes de mantenimiento preventivo: por calendario (días) o por uso (horas de funcionamiento).

-- frecuencia_tipo: dias | horas
CREATE TABLE planes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    titulo TEXT NOT NULL,
    instrucciones TEXT NOT NULL DEFAULT '',
    especialidad TEXT NOT NULL DEFAULT '',
    frecuencia_tipo TEXT NOT NULL,
    frecuencia_valor REAL NOT NULL,
    -- Cuándo se hizo por última vez: fecha (AAAA-MM-DD) y horas de uso del activo en ese momento.
    ultima_fecha TEXT NOT NULL,
    ultimas_horas REAL NOT NULL DEFAULT 0,
    activo INTEGER NOT NULL DEFAULT 1,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
