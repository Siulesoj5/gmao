-- Los gastos que no son de ninguna máquina, repartidos entre todas. Cada vez que se reparte se guarda otra vez entero:
-- el último de cada año es el que vale y los anteriores no se tocan.
CREATE TABLE repartos_comunes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    anio INTEGER NOT NULL,
    -- Según qué: a partes iguales, lo gastado en cada una, lo que vale, sus horas, sus piezas o lo que se diga a mano.
    clave TEXT NOT NULL CHECK (clave IN ('iguales', 'gasto', 'valor', 'horas', 'piezas', 'mano')),
    importe REAL NOT NULL,
    motivo TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id),
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX repartos_comunes_org ON repartos_comunes (organizacion_id, anio);
CREATE INDEX repartos_comunes_usuario ON repartos_comunes (usuario_id);

CREATE TABLE reparto_comun_partes (
    reparto_id INTEGER NOT NULL REFERENCES repartos_comunes(id) ON DELETE CASCADE,
    activo_id INTEGER NOT NULL REFERENCES activos(id),
    peso REAL NOT NULL,
    importe REAL NOT NULL,
    PRIMARY KEY (reparto_id, activo_id)
);
CREATE INDEX reparto_comun_partes_activo ON reparto_comun_partes (activo_id);
