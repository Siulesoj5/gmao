-- Almacén de repuestos: almacenes, artículos, existencias, movimientos y pedidos a proveedores.

CREATE TABLE almacenes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT NOT NULL UNIQUE COLLATE NOCASE,
    nombre TEXT NOT NULL,
    ubicacion_id INTEGER REFERENCES ubicaciones(id),
    activo INTEGER NOT NULL DEFAULT 1
);
INSERT INTO almacenes (codigo, nombre) VALUES ('GEN', 'Almacén general');

-- precio: coste medio ponderado de una unidad, en euros. Se recalcula con cada entrada (ver
--   features/almacen/domain/valoracion.ts).
-- punto_pedido: con estas existencias o menos hay que pedir. Si es NULL se usa stock_minimo.
-- critico: repuesto que hay que tener siempre porque su falta para una máquina crítica.
CREATE TABLE repuestos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT NOT NULL UNIQUE COLLATE NOCASE,
    descripcion TEXT NOT NULL,
    familia TEXT REFERENCES familias_repuesto(codigo),
    unidad TEXT NOT NULL DEFAULT 'ud',
    fabricante TEXT NOT NULL DEFAULT '',
    referencia_fabricante TEXT NOT NULL DEFAULT '',
    proveedor_id INTEGER REFERENCES proveedores(id),
    referencia_proveedor TEXT NOT NULL DEFAULT '',
    precio REAL NOT NULL DEFAULT 0,
    stock_minimo REAL NOT NULL DEFAULT 0,
    stock_maximo REAL,
    punto_pedido REAL,
    critico INTEGER NOT NULL DEFAULT 0,
    notas TEXT NOT NULL DEFAULT '',
    activo INTEGER NOT NULL DEFAULT 1,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Cuántas unidades hay de cada repuesto en cada almacén, y en qué estantería.
CREATE TABLE existencias (
    repuesto_id INTEGER NOT NULL REFERENCES repuestos(id) ON DELETE CASCADE,
    almacen_id INTEGER NOT NULL REFERENCES almacenes(id),
    cantidad REAL NOT NULL DEFAULT 0,
    hueco TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (repuesto_id, almacen_id)
);

-- Qué repuestos lleva cada máquina (su lista de repuestos).
CREATE TABLE repuestos_activos (
    repuesto_id INTEGER NOT NULL REFERENCES repuestos(id) ON DELETE CASCADE,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    cantidad REAL NOT NULL DEFAULT 1,
    PRIMARY KEY (repuesto_id, activo_id)
);

-- estado: borrador | pedido | parcial | recibido | cancelado
-- incidencia: lo que llegó mal (vacío si nada). Cuenta en las estadísticas del proveedor.
CREATE TABLE pedidos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    proveedor_id INTEGER NOT NULL REFERENCES proveedores(id),
    estado TEXT NOT NULL DEFAULT 'borrador',
    referencia TEXT NOT NULL DEFAULT '',
    fecha_pedido TEXT,
    fecha_prevista TEXT,
    fecha_recepcion TEXT,
    incidencia TEXT NOT NULL DEFAULT '',
    notas TEXT NOT NULL DEFAULT '',
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE pedido_lineas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pedido_id INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
    repuesto_id INTEGER NOT NULL REFERENCES repuestos(id),
    cantidad REAL NOT NULL,
    precio REAL NOT NULL DEFAULT 0,
    recibida REAL NOT NULL DEFAULT 0
);

-- tipo: entrada (compra) | salida (a una orden de trabajo) | devolucion (vuelve de una orden) | ajuste (inventario)
-- cantidad: positiva si entra, negativa si sale.
-- precio: coste unitario del movimiento (el de compra en las entradas, el medio en las salidas).
CREATE TABLE movimientos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repuesto_id INTEGER NOT NULL REFERENCES repuestos(id) ON DELETE CASCADE,
    almacen_id INTEGER NOT NULL REFERENCES almacenes(id),
    tipo TEXT NOT NULL,
    cantidad REAL NOT NULL,
    precio REAL NOT NULL DEFAULT 0,
    orden_id INTEGER REFERENCES ordenes(id) ON DELETE SET NULL,
    pedido_id INTEGER REFERENCES pedidos(id) ON DELETE SET NULL,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    comentario TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX movimientos_repuesto ON movimientos (repuesto_id, creado);
CREATE INDEX movimientos_orden ON movimientos (orden_id);
