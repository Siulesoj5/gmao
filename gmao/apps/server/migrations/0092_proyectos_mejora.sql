-- Proyectos de mejora: qué se quiere mejorar, desde dónde, hasta dónde y si se consigue.
-- Ver docs/ingenieria/adr/0075-proyectos-de-mejora.md.
CREATE TABLE proyectos_mejora (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    titulo TEXT NOT NULL,
    problema TEXT NOT NULL,
    metodo TEXT NOT NULL DEFAULT 'pdca' CHECK (metodo IN ('pdca', 'dmaic')),
    -- Las del método; las comprueba el programa.
    fase TEXT NOT NULL,
    vuelta INTEGER NOT NULL DEFAULT 1,
    -- Las acciones con un número mayor que este son las de la vuelta en curso.
    acciones_desde INTEGER NOT NULL DEFAULT 0,
    estado TEXT NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'cerrado', 'cancelado')),
    -- Qué se mide para saber si mejora, cuánto da ahora (y de dónde sale) y a cuánto se quiere llegar.
    medida TEXT NOT NULL,
    unidad TEXT NOT NULL DEFAULT '',
    partida REAL,
    partida_fuente TEXT NOT NULL DEFAULT '',
    objetivo REAL,
    fecha_limite TEXT,
    responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    analisis_id INTEGER REFERENCES analisis(id) ON DELETE SET NULL,
    sugerencia_id INTEGER REFERENCES sugerencias(id) ON DELETE SET NULL,
    impacto INTEGER NOT NULL DEFAULT 3 CHECK (impacto BETWEEN 1 AND 5),
    esfuerzo INTEGER NOT NULL DEFAULT 3 CHECK (esfuerzo BETWEEN 1 AND 5),
    riesgo INTEGER NOT NULL DEFAULT 3 CHECK (riesgo BETWEEN 1 AND 5),
    aprendido TEXT NOT NULL DEFAULT '',
    cerrado TEXT,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX proyectos_mejora_org ON proyectos_mejora (organizacion_id, estado);
CREATE INDEX proyectos_mejora_responsable ON proyectos_mejora (responsable_id);
CREATE INDEX proyectos_mejora_analisis ON proyectos_mejora (analisis_id);
CREATE INDEX proyectos_mejora_sugerencia ON proyectos_mejora (sugerencia_id);
CREATE INDEX proyectos_mejora_creado_por ON proyectos_mejora (creado_por);

-- Lo que se va midiendo.
CREATE TABLE proyecto_medidas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    proyecto_id INTEGER NOT NULL REFERENCES proyectos_mejora(id) ON DELETE CASCADE,
    fecha TEXT NOT NULL,
    valor REAL NOT NULL,
    nota TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX proyecto_medidas_proyecto ON proyecto_medidas (proyecto_id, fecha);
CREATE INDEX proyecto_medidas_usuario ON proyecto_medidas (usuario_id);

-- Qué se hizo en cada fase, o por qué se volvió atrás.
CREATE TABLE proyecto_pasos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    proyecto_id INTEGER NOT NULL REFERENCES proyectos_mejora(id) ON DELETE CASCADE,
    que TEXT NOT NULL CHECK (que IN ('pasar', 'volver', 'otra_vuelta', 'cerrar', 'cancelar')),
    fase TEXT NOT NULL,
    vuelta INTEGER NOT NULL,
    texto TEXT NOT NULL,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX proyecto_pasos_proyecto ON proyecto_pasos (proyecto_id);
CREATE INDEX proyecto_pasos_usuario ON proyecto_pasos (usuario_id);

ALTER TABLE acciones ADD COLUMN proyecto_id INTEGER REFERENCES proyectos_mejora(id) ON DELETE CASCADE;
CREATE INDEX acciones_proyecto ON acciones (proyecto_id);
