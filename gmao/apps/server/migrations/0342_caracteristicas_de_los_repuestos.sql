-- Qué características se piden a cada familia de repuestos y las de cada repuesto (ADR 0189). Como en las máquinas, cada
-- cambio de la lista es una versión nueva y el tipo y la unidad van en la clave: lo que se escribió en otra unidad se
-- conserva tal cual. El catálogo es común a todas las organizaciones, y esto también.
CREATE TABLE familia_caracteristicas (
    familia TEXT NOT NULL REFERENCES familias_repuesto(codigo) ON UPDATE CASCADE ON DELETE CASCADE,
    version INTEGER NOT NULL,
    campos TEXT NOT NULL,
    motivo TEXT NOT NULL,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (familia, version)
);
CREATE INDEX familia_caracteristicas_usuario ON familia_caracteristicas (usuario_id);

CREATE TABLE repuesto_caracteristicas (
    repuesto_id INTEGER NOT NULL REFERENCES repuestos(id) ON DELETE CASCADE,
    clave TEXT NOT NULL,
    tipo TEXT NOT NULL,
    unidad TEXT NOT NULL DEFAULT '',
    nombre TEXT NOT NULL,
    valor TEXT NOT NULL,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    actualizado TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (repuesto_id, clave, tipo, unidad)
);
CREATE INDEX repuesto_caracteristicas_usuario ON repuesto_caracteristicas (usuario_id);
-- Buscar repuestos de una familia.
CREATE INDEX IF NOT EXISTS repuestos_familia ON repuestos (familia);
