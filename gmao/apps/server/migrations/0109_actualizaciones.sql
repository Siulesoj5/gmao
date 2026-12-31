-- Actualizaciones anunciadas, ventanas por organización y versiones que de verdad se han instalado.
-- Ver docs/ingenieria/adr/0069-actualizaciones-anunciadas.md.

-- Cuándo prefiere cada organización que se actualice: días de la semana (1 lunes … 7 domingo, separados por comas) y
-- de qué hora a qué hora, en la hora de la instalación. Si `hasta` no es posterior a `desde`, acaba al día siguiente.
-- La de la organización central es el límite de todas.
CREATE TABLE ventanas_actualizacion (
    organizacion_id INTEGER PRIMARY KEY REFERENCES organizaciones (id),
    dias TEXT NOT NULL,
    desde TEXT NOT NULL,
    hasta TEXT NOT NULL,
    cambiada TEXT NOT NULL,
    cambiada_por INTEGER REFERENCES usuarios (id)
);

-- Cada actualización anunciada a las organizaciones.
CREATE TABLE actualizaciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    version TEXT NOT NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('correctiva', 'seguridad', 'evolutiva', 'adaptativa', 'perfectiva', 'emergencia')),
    resumen TEXT NOT NULL,
    -- Cuándo se instalará (UTC).
    previsto TEXT NOT NULL,
    -- Con qué se ha comprobado antes (el ensayo de las migraciones, la instalación de pruebas…).
    prevalidacion TEXT NOT NULL DEFAULT '',
    emergencia INTEGER NOT NULL DEFAULT 0 CHECK (emergencia IN (0, 1)),
    motivo_emergencia TEXT NOT NULL DEFAULT '',
    estado TEXT NOT NULL DEFAULT 'anunciada' CHECK (estado IN ('anunciada', 'instalada', 'cancelada')),
    instalada TEXT,
    motivo_cancelacion TEXT NOT NULL DEFAULT '',
    creada TEXT NOT NULL,
    creada_por INTEGER REFERENCES usuarios (id)
);
CREATE UNIQUE INDEX actualizaciones_version_viva ON actualizaciones (version) WHERE estado <> 'cancelada';

-- Las versiones que el programa ha visto en marcha, con el identificador del despliegue de Cloudflare. No se cambia.
CREATE TABLE versiones_instaladas (
    version TEXT NOT NULL,
    despliegue TEXT NOT NULL,
    vista TEXT NOT NULL,
    PRIMARY KEY (version, despliegue)
) WITHOUT ROWID;
CREATE TRIGGER versiones_instaladas_no_se_cambian BEFORE UPDATE ON versiones_instaladas
BEGIN
    SELECT RAISE(ABORT, 'El historial de versiones no se cambia');
END;
CREATE TRIGGER versiones_instaladas_no_se_borran BEFORE DELETE ON versiones_instaladas
BEGIN
    SELECT RAISE(ABORT, 'El historial de versiones no se borra');
END;
