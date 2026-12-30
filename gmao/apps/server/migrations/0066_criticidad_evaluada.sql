-- Criticidad de las máquinas con criterios. Ver docs/ingenieria/adr/0027-criticidad-con-criterios.md.

-- Cada cambio de criterios es una versión nueva; sin ninguna, valen los de `activos/domain/criticidad.ts` (versión 0).
CREATE TABLE criticidad_metodos (
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    metodo TEXT NOT NULL,
    motivo TEXT NOT NULL,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (organizacion_id, version)
);

-- `metodo`: los criterios con los que se hizo, para que un cambio posterior no altere lo que se decidió.
CREATE TABLE criticidad_evaluaciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    metodo TEXT NOT NULL,
    puntos TEXT NOT NULL,
    media REAL NOT NULL,
    nivel TEXT NOT NULL,
    por_veto TEXT NOT NULL DEFAULT '',
    evidencias TEXT NOT NULL,
    revisar TEXT,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX criticidad_evaluaciones_activo ON criticidad_evaluaciones (activo_id, id);
