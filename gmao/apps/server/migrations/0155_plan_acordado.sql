-- La semana acordada, por qué se cambia una fecha y qué frena una orden. Ver docs/ingenieria/adr/0091-semana-acordada.md.
CREATE TABLE motivos_fecha (
    codigo TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    activo INTEGER NOT NULL DEFAULT 1
);
INSERT INTO motivos_fecha (codigo, nombre) VALUES
    ('AVE', 'Ha entrado una avería'),
    ('MAT', 'Falta material'),
    ('GEN', 'Falta gente'),
    ('PRO', 'Producción no puede parar la máquina'),
    ('EXT', 'El servicio externo no puede'),
    ('LAR', 'Otro trabajo se ha alargado'),
    ('ERR', 'Estaba mal puesto'),
    ('PAR', 'Por una parada programada');

-- Cada cambio de día o de persona. Sin motivo cuando la semana no estaba acordada.
CREATE TABLE orden_fechas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    de TEXT,
    a TEXT,
    de_persona_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    a_persona_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    motivo TEXT REFERENCES motivos_fecha(codigo) ON UPDATE CASCADE,
    nota TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX orden_fechas_orden ON orden_fechas (orden_id, id);
CREATE INDEX orden_fechas_motivo ON orden_fechas (motivo);
CREATE INDEX orden_fechas_de_persona ON orden_fechas (de_persona_id);
CREATE INDEX orden_fechas_a_persona ON orden_fechas (a_persona_id);
CREATE INDEX orden_fechas_usuario ON orden_fechas (usuario_id);

-- Lo que impide hacer una orden, quién lo mueve y para cuándo. Sin `resuelto`, sigue frenándola.
CREATE TABLE orden_frenos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    que TEXT NOT NULL CHECK (que IN ('material', 'gente', 'maquina', 'externo', 'documentos', 'seguridad', 'otro')),
    detalle TEXT NOT NULL,
    responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    previsto TEXT,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    resuelto TEXT,
    resuelto_por_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE INDEX orden_frenos_orden ON orden_frenos (orden_id, resuelto);
CREATE INDEX orden_frenos_responsable ON orden_frenos (responsable_id);
CREATE INDEX orden_frenos_usuario ON orden_frenos (usuario_id);
CREATE INDEX orden_frenos_resuelto_por ON orden_frenos (resuelto_por_id);

-- Cada vez que se acuerda una semana se guarda lo que se iba a hacer. No se cambia: si hace falta, se acuerda otra vez.
CREATE TABLE semanas_acordadas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    lunes TEXT NOT NULL,
    nota TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creada TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX semanas_acordadas_organizacion ON semanas_acordadas (organizacion_id, lunes);
CREATE INDEX semanas_acordadas_usuario ON semanas_acordadas (usuario_id);

CREATE TABLE semana_ordenes (
    semana_id INTEGER NOT NULL REFERENCES semanas_acordadas(id) ON DELETE CASCADE,
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    fecha TEXT NOT NULL,
    persona_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    horas REAL NOT NULL,
    PRIMARY KEY (semana_id, orden_id)
);
CREATE INDEX semana_ordenes_orden ON semana_ordenes (orden_id);
CREATE INDEX semana_ordenes_persona ON semana_ordenes (persona_id);
