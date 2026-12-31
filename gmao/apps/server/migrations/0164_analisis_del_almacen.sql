-- Clasificación ABC del almacén y qué hacer con lo que sobra. Ver docs/ingenieria/adr/0101-analisis-del-almacen.md.

-- Cada cálculo que se guarda. No cambia después: lo que se corrige a mano va aparte.
CREATE TABLE abc_calculos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL,
    desde TEXT NOT NULL,
    hasta TEXT NOT NULL,
    corte_a INTEGER NOT NULL,
    corte_b INTEGER NOT NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE INDEX abc_calculos_org ON abc_calculos (organizacion_id);
CREATE INDEX abc_calculos_creado_por ON abc_calculos (creado_por);

CREATE TABLE abc_lineas (
    calculo_id INTEGER NOT NULL REFERENCES abc_calculos(id) ON DELETE CASCADE,
    repuesto_id INTEGER NOT NULL REFERENCES repuestos(id) ON DELETE CASCADE,
    unidades REAL NOT NULL,
    importe REAL NOT NULL,
    porcentaje REAL NOT NULL,
    acumulado REAL NOT NULL,
    clase TEXT NOT NULL CHECK (clase IN ('A', 'B', 'C')),
    -- La clase puesta a mano, y por qué.
    clase_revisada TEXT CHECK (clase_revisada IN ('A', 'B', 'C')),
    motivo TEXT NOT NULL DEFAULT '',
    revisada_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    PRIMARY KEY (calculo_id, repuesto_id)
);
CREATE INDEX abc_lineas_repuesto ON abc_lineas (repuesto_id);
CREATE INDEX abc_lineas_revisada_por ON abc_lineas (revisada_por);

-- Qué se decide con un repuesto que no se mueve o del que hay de más. La última es la que vale.
CREATE TABLE sobrantes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    repuesto_id INTEGER NOT NULL REFERENCES repuestos(id) ON DELETE CASCADE,
    causa TEXT NOT NULL,
    decision TEXT NOT NULL CHECK (decision IN ('mantener', 'consumir', 'devolver', 'reparar', 'baja')),
    alternativa_id INTEGER REFERENCES repuestos(id) ON DELETE SET NULL,
    -- Lo que había y lo que valía al decidir.
    existencias REAL NOT NULL,
    valor REAL NOT NULL,
    revisar_el TEXT,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE INDEX sobrantes_org ON sobrantes (organizacion_id);
CREATE INDEX sobrantes_repuesto ON sobrantes (repuesto_id);
CREATE INDEX sobrantes_alternativa ON sobrantes (alternativa_id);
CREATE INDEX sobrantes_creado_por ON sobrantes (creado_por);
