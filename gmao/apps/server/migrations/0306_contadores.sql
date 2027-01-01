-- Lo que cuenta cada máquina además de sus horas: kilómetros, ciclos, piezas. Ver docs/ingenieria/adr/0145-contadores.md.
CREATE TABLE contadores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL,
    unidad TEXT NOT NULL,
    -- Lo que lleva en total = lo que marca + desfase, que cambia al ponerle otro o volverlo a cero.
    valor REAL NOT NULL,
    desfase REAL NOT NULL DEFAULT 0,
    retirado INTEGER NOT NULL DEFAULT 0 CHECK (retirado IN (0, 1)),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX contadores_nombre ON contadores (activo_id, nombre) WHERE retirado = 0;
CREATE INDEX contadores_activo ON contadores (activo_id);
CREATE INDEX contadores_creado_por ON contadores (creado_por);

CREATE TABLE contador_lecturas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    contador_id INTEGER NOT NULL REFERENCES contadores(id) ON DELETE CASCADE,
    fecha TEXT NOT NULL,
    marca REAL NOT NULL,
    valor REAL NOT NULL,
    -- 1: es lo que marca uno nuevo, o el mismo después de volver a cero.
    cambio INTEGER NOT NULL DEFAULT 0 CHECK (cambio IN (0, 1)),
    motivo TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX contador_lecturas_contador ON contador_lecturas (contador_id, fecha);
CREATE INDEX contador_lecturas_usuario ON contador_lecturas (usuario_id);

-- Un plan por calendario o por horas, que también toca al llegar a una cantidad de un contador.
CREATE TABLE plan_contadores (
    plan_id INTEGER PRIMARY KEY REFERENCES planes(id) ON DELETE CASCADE,
    contador_id INTEGER NOT NULL REFERENCES contadores(id) ON DELETE CASCADE,
    cada REAL NOT NULL CHECK (cada > 0),
    -- Lo que llevaba el contador la última vez que se hizo.
    ultimo REAL NOT NULL,
    pedido_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    -- Hasta entonces no cuenta. Si la organización no pide aprobación, es el mismo momento.
    aprobado TEXT,
    aprobado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE INDEX plan_contadores_contador ON plan_contadores (contador_id);
CREATE INDEX plan_contadores_pedido_por ON plan_contadores (pedido_por);
CREATE INDEX plan_contadores_aprobado_por ON plan_contadores (aprobado_por);
