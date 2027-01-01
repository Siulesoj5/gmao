-- Un puesto es el sitio que una máquina ocupa en la producción («Bomba de refrigeración 1»). La máquina se puede
-- cambiar por otra y el puesto sigue, con lo que le pasó a cada una mientras estuvo en él.
CREATE TABLE posiciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    codigo TEXT NOT NULL COLLATE NOCASE,
    nombre TEXT NOT NULL,
    ubicacion_id INTEGER REFERENCES ubicaciones(id) ON DELETE SET NULL,
    funcion TEXT NOT NULL DEFAULT '',
    -- Lo que tiene que cumplir la máquina que se ponga.
    requisitos TEXT NOT NULL DEFAULT '',
    activo INTEGER NOT NULL DEFAULT 1,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (organizacion_id, codigo)
);
CREATE INDEX posiciones_ubicacion ON posiciones (ubicacion_id);
CREATE INDEX posiciones_creado_por ON posiciones (creado_por);

-- Qué máquina estuvo en cada puesto y cuándo. Una máquina solo está en un puesto y un puesto solo tiene una máquina.
CREATE TABLE posicion_ocupaciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    posicion_id INTEGER NOT NULL REFERENCES posiciones(id) ON DELETE CASCADE,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    desde TEXT NOT NULL,
    hasta TEXT,
    motivo TEXT NOT NULL,
    motivo_salida TEXT NOT NULL DEFAULT '',
    orden_id INTEGER REFERENCES ordenes(id) ON DELETE SET NULL,
    puesta_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    quitada_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX posicion_ocupaciones_maquina ON posicion_ocupaciones (activo_id) WHERE hasta IS NULL;
CREATE UNIQUE INDEX posicion_ocupaciones_puesto ON posicion_ocupaciones (posicion_id) WHERE hasta IS NULL;
CREATE INDEX posicion_ocupaciones_de ON posicion_ocupaciones (posicion_id, desde);
CREATE INDEX posicion_ocupaciones_activo ON posicion_ocupaciones (activo_id);
CREATE INDEX posicion_ocupaciones_orden ON posicion_ocupaciones (orden_id);
CREATE INDEX posicion_ocupaciones_puesta_por ON posicion_ocupaciones (puesta_por);
CREATE INDEX posicion_ocupaciones_quitada_por ON posicion_ocupaciones (quitada_por);

-- Un plan va con su máquina o, con puesto, se queda en el puesto cuando la máquina se cambia.
ALTER TABLE planes ADD COLUMN posicion_id INTEGER REFERENCES posiciones(id) ON DELETE SET NULL;
CREATE INDEX planes_posicion ON planes (posicion_id) WHERE posicion_id IS NOT NULL;

-- Un plan de un puesto al que le han cambiado la máquina no crea órdenes hasta que alguien mira si vale para la nueva.
CREATE TABLE plan_sustituciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plan_id INTEGER NOT NULL REFERENCES planes(id) ON DELETE CASCADE,
    de_activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    -- Las horas de la que salió, el día que salió. Con ellas se sabe cuántas llevaba desde la última vez.
    de_horas REAL NOT NULL,
    -- Vacío mientras el puesto está sin máquina.
    a_activo_id INTEGER REFERENCES activos(id) ON DELETE CASCADE,
    decision TEXT NOT NULL DEFAULT '' CHECK (decision IN ('', 'sigue', 'empieza', 'no_vale', 'vuelve')),
    comentario TEXT NOT NULL DEFAULT '',
    decidida TEXT,
    decidida_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX plan_sustituciones_abierta ON plan_sustituciones (plan_id) WHERE decision = '';
CREATE INDEX plan_sustituciones_plan ON plan_sustituciones (plan_id);
CREATE INDEX plan_sustituciones_de ON plan_sustituciones (de_activo_id);
CREATE INDEX plan_sustituciones_a ON plan_sustituciones (a_activo_id);
CREATE INDEX plan_sustituciones_decidida_por ON plan_sustituciones (decidida_por);
