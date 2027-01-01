-- Piezas que se arreglan y vuelven al almacén. Ver docs/ingenieria/adr/0115-reparar-piezas-del-almacen.md
CREATE TABLE reparaciones_material (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    repuesto_id INTEGER NOT NULL REFERENCES repuestos(id),
    cantidad REAL NOT NULL CHECK (cantidad > 0),
    -- La orden de trabajo en la que se quitó, si fue en una.
    orden_id INTEGER REFERENCES ordenes(id) ON DELETE SET NULL,
    que_le_pasa TEXT NOT NULL,
    -- Mientras no sea apta no cuenta en las existencias.
    estado TEXT NOT NULL DEFAULT 'por_reparar'
        CHECK (estado IN ('por_reparar', 'reparando', 'por_comprobar', 'apta', 'baja')),
    -- Vacío: la arregla el personal propio.
    proveedor_id INTEGER REFERENCES proveedores(id),
    prevista TEXT,
    -- Lo que valía cada una al salir del almacén. Cero si se quitó de una máquina: ya se contó como gasto.
    valor REAL NOT NULL DEFAULT 0 CHECK (valor >= 0),
    coste REAL NOT NULL DEFAULT 0 CHECK (coste >= 0),
    aptas REAL,
    almacen_id INTEGER REFERENCES almacenes(id),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX reparaciones_material_org ON reparaciones_material (organizacion_id, estado);
CREATE INDEX reparaciones_material_repuesto ON reparaciones_material (repuesto_id);
CREATE INDEX reparaciones_material_orden ON reparaciones_material (orden_id);
CREATE INDEX reparaciones_material_proveedor ON reparaciones_material (proveedor_id);
CREATE INDEX reparaciones_material_almacen ON reparaciones_material (almacen_id);
CREATE INDEX reparaciones_material_creado_por ON reparaciones_material (creado_por);

-- Todo lo que le ha pasado. No se cambia ni se borra.
CREATE TABLE reparacion_material_pasos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reparacion_id INTEGER NOT NULL REFERENCES reparaciones_material(id) ON DELETE CASCADE,
    paso TEXT NOT NULL CHECK (paso IN ('apuntada', 'enviada', 'arreglada', 'comprobada', 'otra_vez', 'baja')),
    texto TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX reparacion_material_pasos_reparacion ON reparacion_material_pasos (reparacion_id);
CREATE INDEX reparacion_material_pasos_usuario ON reparacion_material_pasos (usuario_id);
