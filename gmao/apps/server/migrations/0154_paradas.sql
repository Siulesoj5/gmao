-- Paradas programadas: sus trabajos, qué va antes de qué y lo que se acordó. Ver docs/ingenieria/adr/0090-paradas-programadas.md.
CREATE TABLE paradas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL,
    objetivo TEXT NOT NULL DEFAULT '',
    contingencia TEXT NOT NULL DEFAULT '',
    responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    desde TEXT NOT NULL,
    hasta TEXT NOT NULL,
    -- Cuándo se empieza cada día, cuántas horas se trabaja y si también sábados y domingos.
    hora TEXT NOT NULL DEFAULT '08:00',
    horas_dia REAL NOT NULL DEFAULT 8 CHECK (horas_dia > 0 AND horas_dia <= 24),
    fines_de_semana INTEGER NOT NULL DEFAULT 0 CHECK (fines_de_semana IN (0, 1)),
    estado TEXT NOT NULL DEFAULT 'propuesta' CHECK (estado IN ('propuesta', 'acordada', 'terminada', 'cancelada')),
    acordada_con TEXT NOT NULL DEFAULT '',
    acordada TEXT,
    acordada_por_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    real_desde TEXT,
    real_hasta TEXT,
    conclusion TEXT NOT NULL DEFAULT '',
    creado_por_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX paradas_organizacion ON paradas (organizacion_id, desde);
CREATE INDEX paradas_responsable ON paradas (responsable_id);
CREATE INDEX paradas_acordada_por ON paradas (acordada_por_id);
CREATE INDEX paradas_creado_por ON paradas (creado_por_id);

CREATE TABLE parada_activos (
    parada_id INTEGER NOT NULL REFERENCES paradas(id) ON DELETE CASCADE,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    PRIMARY KEY (parada_id, activo_id)
);
CREATE INDEX parada_activos_activo ON parada_activos (activo_id);

CREATE TABLE parada_trabajos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    parada_id INTEGER NOT NULL REFERENCES paradas(id) ON DELETE CASCADE,
    fase TEXT NOT NULL CHECK (fase IN ('preparacion', 'intervencion', 'pruebas', 'retorno')),
    nombre TEXT NOT NULL,
    orden_id INTEGER REFERENCES ordenes(id) ON DELETE SET NULL,
    -- 0 horas: es un hito. Las otras dos, si no está claro cuánto lleva.
    horas REAL NOT NULL CHECK (horas >= 0),
    optimista REAL,
    pesimista REAL,
    -- Horas de trabajo desde el principio de la parada antes de las que no puede empezar.
    no_antes REAL NOT NULL DEFAULT 0 CHECK (no_antes >= 0),
    hecho TEXT,
    hecho_por_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE INDEX parada_trabajos_parada ON parada_trabajos (parada_id);
CREATE INDEX parada_trabajos_orden ON parada_trabajos (orden_id);
CREATE INDEX parada_trabajos_hecho_por ON parada_trabajos (hecho_por_id);

-- FC: uno empieza cuando acaba el otro. CC: empiezan a la vez. FF: acaban a la vez. CF: uno acaba cuando empieza el otro.
CREATE TABLE parada_dependencias (
    antes_id INTEGER NOT NULL REFERENCES parada_trabajos(id) ON DELETE CASCADE,
    despues_id INTEGER NOT NULL REFERENCES parada_trabajos(id) ON DELETE CASCADE,
    tipo TEXT NOT NULL DEFAULT 'FC' CHECK (tipo IN ('FC', 'CC', 'FF', 'CF')),
    desfase REAL NOT NULL DEFAULT 0,
    obligatoria INTEGER NOT NULL DEFAULT 1 CHECK (obligatoria IN (0, 1)),
    PRIMARY KEY (antes_id, despues_id),
    CHECK (antes_id <> despues_id)
);
CREATE INDEX parada_dependencias_despues ON parada_dependencias (despues_id);

-- Las fechas que se acordaron. No se cambian: si hay que cambiar el plan, se guardan otras.
CREATE TABLE parada_bases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    parada_id INTEGER NOT NULL REFERENCES paradas(id) ON DELETE CASCADE,
    motivo TEXT NOT NULL DEFAULT '',
    creado_por_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX parada_bases_parada ON parada_bases (parada_id);
CREATE INDEX parada_bases_creado_por ON parada_bases (creado_por_id);
CREATE TABLE parada_base_trabajos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    base_id INTEGER NOT NULL REFERENCES parada_bases(id) ON DELETE CASCADE,
    trabajo_id INTEGER REFERENCES parada_trabajos(id) ON DELETE SET NULL,
    nombre TEXT NOT NULL,
    inicio TEXT NOT NULL,
    fin TEXT NOT NULL,
    horas REAL NOT NULL
);
CREATE INDEX parada_base_trabajos_base ON parada_base_trabajos (base_id);
CREATE INDEX parada_base_trabajos_trabajo ON parada_base_trabajos (trabajo_id);

-- La ventana del plan semanal que pone una parada acordada.
ALTER TABLE ventanas_parada ADD COLUMN parada_id INTEGER REFERENCES paradas(id) ON DELETE CASCADE;
CREATE INDEX ventanas_parada_parada ON ventanas_parada (parada_id);
