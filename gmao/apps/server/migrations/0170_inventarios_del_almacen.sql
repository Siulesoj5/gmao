-- Inventarios del almacén en varios días. Ver docs/ingenieria/adr/0107-inventarios-del-almacen-por-jornadas.md.
CREATE TABLE almacen_inventarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    nombre TEXT NOT NULL,
    desde TEXT NOT NULL,
    hasta TEXT NOT NULL,
    -- Al acabar este día es cuando se dice lo que había. No tiene que ser un día en el que se cuente.
    corte TEXT NOT NULL,
    -- Una diferencia de más euros que estos hay que explicarla.
    tolerancia REAL CHECK (tolerancia >= 0),
    estado TEXT NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'cerrado')),
    copia_de INTEGER REFERENCES almacen_inventarios(id) ON DELETE SET NULL,
    -- Por qué se cerró con algo sin contar.
    motivo TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    cerrado TEXT,
    cerrado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    CHECK (desde <= hasta)
);
CREATE INDEX almacen_inventarios_organizacion ON almacen_inventarios (organizacion_id, estado);
CREATE INDEX almacen_inventarios_copia ON almacen_inventarios (copia_de);
CREATE INDEX almacen_inventarios_creado_por ON almacen_inventarios (creado_por);
CREATE INDEX almacen_inventarios_cerrado_por ON almacen_inventarios (cerrado_por);

-- Qué se cuenta cada día y quién.
CREATE TABLE almacen_jornadas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    inventario_id INTEGER NOT NULL REFERENCES almacen_inventarios(id) ON DELETE CASCADE,
    almacen_id INTEGER NOT NULL REFERENCES almacenes(id),
    -- Cómo empieza el hueco de lo que se cuenta. Vacía, el almacén entero.
    zona TEXT NOT NULL DEFAULT '',
    dia TEXT NOT NULL,
    responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    recuento_id INTEGER REFERENCES recuentos(id) ON DELETE SET NULL,
    UNIQUE (inventario_id, almacen_id, zona)
);
CREATE INDEX almacen_jornadas_almacen ON almacen_jornadas (almacen_id);
CREATE INDEX almacen_jornadas_responsable ON almacen_jornadas (responsable_id);
CREATE UNIQUE INDEX almacen_jornadas_recuento ON almacen_jornadas (recuento_id);

-- Lo que había al corte. Con el inventario cerrado ya no cambia, aunque el almacén siga moviéndose.
CREATE TABLE almacen_inventario_lineas (
    inventario_id INTEGER NOT NULL REFERENCES almacen_inventarios(id) ON DELETE CASCADE,
    almacen_id INTEGER NOT NULL REFERENCES almacenes(id),
    repuesto_id INTEGER NOT NULL REFERENCES repuestos(id) ON DELETE CASCADE,
    -- Lo que decía el programa al corte, sin los ajustes de este inventario.
    libro REAL NOT NULL,
    precio REAL NOT NULL,
    -- Lo que falta (negativo) o sobra. Nula, no se contó.
    diferencia REAL,
    PRIMARY KEY (inventario_id, almacen_id, repuesto_id)
);
CREATE INDEX almacen_inventario_lineas_almacen ON almacen_inventario_lineas (almacen_id);
CREATE INDEX almacen_inventario_lineas_repuesto ON almacen_inventario_lineas (repuesto_id);

ALTER TABLE recuentos ADD COLUMN zona TEXT NOT NULL DEFAULT '';
-- Por qué se da por buena una diferencia grande o que deja órdenes sin su repuesto.
ALTER TABLE recuento_lineas ADD COLUMN motivo TEXT NOT NULL DEFAULT '';
