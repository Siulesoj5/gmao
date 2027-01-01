-- Presupuesto aprobado, sus cambios y los meses de gasto cerrados. Ver docs/ingenieria/adr/0102-presupuesto-aprobado-y-meses-cerrados.md.

-- Desde que está aprobado, cada cambio se explica.
CREATE TABLE presupuesto_aprobaciones (
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    anio INTEGER NOT NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    PRIMARY KEY (organizacion_id, anio)
);
CREATE INDEX presupuesto_aprobaciones_creado_por ON presupuesto_aprobaciones (creado_por);

-- El presupuesto inicial de cada máquina es el de ahora menos lo que suman sus cambios.
CREATE TABLE presupuesto_cambios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    anio INTEGER NOT NULL,
    -- NULL: el total del taller.
    activo_id INTEGER REFERENCES activos(id) ON DELETE CASCADE,
    antes REAL NOT NULL,
    despues REAL NOT NULL,
    motivo TEXT NOT NULL,
    -- Dinero que pasa de una máquina a otra: son dos cambios.
    traspaso INTEGER NOT NULL DEFAULT 0,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE INDEX presupuesto_cambios_org ON presupuesto_cambios (organizacion_id, anio);
CREATE INDEX presupuesto_cambios_activo ON presupuesto_cambios (activo_id);
CREATE INDEX presupuesto_cambios_creado_por ON presupuesto_cambios (creado_por);

-- Lo que se gastó cada mes, como estaba al cerrarlo. Lo que llega después cuenta en el primer mes sin cerrar.
CREATE TABLE coste_cierres (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    mes TEXT NOT NULL,
    mano_obra REAL NOT NULL,
    repuestos REAL NOT NULL,
    otros_materiales REAL NOT NULL,
    externo REAL NOT NULL,
    -- Qué parte viene de cambios en meses que ya estaban cerrados.
    ajuste REAL NOT NULL DEFAULT 0,
    -- Por qué se cerró aunque faltaban datos.
    motivo TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    reabierto TEXT,
    reabierto_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    reabierto_motivo TEXT NOT NULL DEFAULT ''
);
CREATE UNIQUE INDEX coste_cierres_mes ON coste_cierres (organizacion_id, mes) WHERE reabierto IS NULL;
CREATE INDEX coste_cierres_org ON coste_cierres (organizacion_id, mes);
CREATE INDEX coste_cierres_creado_por ON coste_cierres (creado_por);
CREATE INDEX coste_cierres_reabierto_por ON coste_cierres (reabierto_por);
