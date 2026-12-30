-- Estudios de un proceso: gráficos de control y capacidad. Ver docs/ingenieria/adr/0073-estudios-de-proceso.md.
CREATE TABLE estudios_proceso (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    nombre TEXT NOT NULL,
    activo_id INTEGER REFERENCES activos(id) ON DELETE CASCADE,
    -- De dónde salen las medidas, si no se pegan: una de las cosas que comprueba un plan de control, por su nombre.
    plan_id INTEGER REFERENCES control_planes(id) ON DELETE SET NULL,
    caracteristica TEXT NOT NULL,
    grafico TEXT NOT NULL CHECK (grafico IN ('x_mr', 'x_r', 'x_s', 'p', 'np', 'c', 'u')),
    -- Cuántas medidas forman un punto. En np, de cuántas piezas es la muestra.
    tamano INTEGER NOT NULL DEFAULT 1 CHECK (tamano BETWEEN 1 AND 100000),
    por_que TEXT NOT NULL DEFAULT '',
    de_maquina INTEGER NOT NULL DEFAULT 0 CHECK (de_maquina IN (0, 1)),
    condiciones TEXT NOT NULL DEFAULT '',
    unidad TEXT NOT NULL DEFAULT '',
    -- Lo que se pide a la pieza. No interviene en los límites de control.
    min REAL,
    max REAL,
    objetivo REAL,
    reglas TEXT NOT NULL CHECK (json_valid(reglas)),
    conclusion TEXT NOT NULL DEFAULT '',
    concluido_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    concluido TEXT,
    archivado INTEGER NOT NULL DEFAULT 0 CHECK (archivado IN (0, 1)),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX estudios_proceso_org ON estudios_proceso (organizacion_id, archivado);
CREATE INDEX estudios_proceso_activo ON estudios_proceso (activo_id);
CREATE INDEX estudios_proceso_plan ON estudios_proceso (plan_id);
CREATE INDEX estudios_proceso_concluido ON estudios_proceso (concluido_por);
CREATE INDEX estudios_proceso_creado ON estudios_proceso (creado_por);

-- Cada punto del gráfico, con las medidas que lo forman, en el orden en que se hicieron.
CREATE TABLE estudio_puntos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    estudio_id INTEGER NOT NULL REFERENCES estudios_proceso(id) ON DELETE CASCADE,
    numero INTEGER NOT NULL,
    fecha TEXT NOT NULL,
    control_id INTEGER REFERENCES controles(id) ON DELETE SET NULL,
    valores TEXT NOT NULL CHECK (json_valid(valores)),
    tamano INTEGER,
    apartado INTEGER NOT NULL DEFAULT 0 CHECK (apartado IN (0, 1)),
    motivo TEXT NOT NULL DEFAULT '',
    apartado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    nota TEXT NOT NULL DEFAULT '',
    nota_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (estudio_id, numero)
);
CREATE INDEX estudio_puntos_control ON estudio_puntos (control_id);
CREATE INDEX estudio_puntos_apartado_por ON estudio_puntos (apartado_por);
CREATE INDEX estudio_puntos_nota_por ON estudio_puntos (nota_por);

-- Los límites que se dan por buenos para seguir el proceso. Valen los últimos; los anteriores se conservan.
CREATE TABLE estudio_limites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    estudio_id INTEGER NOT NULL REFERENCES estudios_proceso(id) ON DELETE CASCADE,
    numero INTEGER NOT NULL,
    centro REAL NOT NULL,
    sigma REAL,
    -- Hasta qué punto se miró y con cuántos.
    hasta INTEGER NOT NULL,
    puntos INTEGER NOT NULL,
    motivo TEXT NOT NULL,
    aprobado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (estudio_id, numero)
);
CREATE INDEX estudio_limites_aprobado_por ON estudio_limites (aprobado_por);
