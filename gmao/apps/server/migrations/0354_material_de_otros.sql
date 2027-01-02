-- Lo que se puede gastar del material de otra empresa guardado aquí, y los cambios de dueño.
CREATE TABLE permisos_material (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    almacen_id INTEGER NOT NULL REFERENCES almacenes(id) ON DELETE CASCADE,
    -- NULL: cualquiera de los que hay en el almacén.
    repuesto_id INTEGER REFERENCES repuestos(id) ON DELETE CASCADE,
    -- NULL: en cualquier máquina.
    activo_id INTEGER REFERENCES activos(id) ON DELETE CASCADE,
    cobertura_id INTEGER REFERENCES coberturas(id),
    -- NULL: sin tope.
    cantidad REAL CHECK (cantidad > 0),
    desde TEXT NOT NULL,
    hasta TEXT,
    -- El correo, el albarán o el acuerdo en el que lo dicen.
    documento TEXT NOT NULL,
    condiciones TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id),
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    retirado TEXT,
    retirado_por INTEGER REFERENCES usuarios(id),
    motivo TEXT NOT NULL DEFAULT ''
);
CREATE INDEX permisos_material_almacen ON permisos_material (almacen_id, repuesto_id);
CREATE INDEX permisos_material_repuesto ON permisos_material (repuesto_id);
CREATE INDEX permisos_material_activo ON permisos_material (activo_id);
CREATE INDEX permisos_material_cobertura ON permisos_material (cobertura_id);
CREATE INDEX permisos_material_usuario ON permisos_material (usuario_id);
CREATE INDEX permisos_material_retirado_por ON permisos_material (retirado_por);

-- Con qué permiso salió (o a cuál vuelve) lo que era de otra empresa.
ALTER TABLE movimientos ADD COLUMN permiso_id INTEGER REFERENCES permisos_material(id);
CREATE INDEX movimientos_permiso ON movimientos (permiso_id) WHERE permiso_id IS NOT NULL;

CREATE TABLE cambios_de_dueno (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    repuesto_id INTEGER NOT NULL REFERENCES repuestos(id),
    lote_id INTEGER REFERENCES lotes(id),
    cantidad REAL NOT NULL CHECK (cantidad > 0),
    de_almacen INTEGER NOT NULL REFERENCES almacenes(id),
    a_almacen INTEGER NOT NULL REFERENCES almacenes(id),
    -- De quién era y de quién es. NULL: nuestro.
    de_dueno INTEGER REFERENCES proveedores(id),
    a_dueno INTEGER REFERENCES proveedores(id),
    -- Lo acordado por unidad.
    precio REAL NOT NULL CHECK (precio >= 0),
    causa TEXT NOT NULL CHECK (causa IN ('compra', 'venta', 'cesion', 'fin_contrato', 'otra')),
    documento TEXT NOT NULL,
    notas TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id),
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX cambios_de_dueno_org ON cambios_de_dueno (organizacion_id, id);
CREATE INDEX cambios_de_dueno_repuesto ON cambios_de_dueno (repuesto_id);
CREATE INDEX cambios_de_dueno_lote ON cambios_de_dueno (lote_id);
CREATE INDEX cambios_de_dueno_de ON cambios_de_dueno (de_almacen);
CREATE INDEX cambios_de_dueno_a ON cambios_de_dueno (a_almacen);
CREATE INDEX cambios_de_dueno_de_dueno ON cambios_de_dueno (de_dueno);
CREATE INDEX cambios_de_dueno_a_dueno ON cambios_de_dueno (a_dueno);
CREATE INDEX cambios_de_dueno_usuario ON cambios_de_dueno (usuario_id);
