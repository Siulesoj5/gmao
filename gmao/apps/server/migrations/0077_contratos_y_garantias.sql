-- Contratos de mantenimiento y garantías. Ver docs/ingenieria/adr/0050-contratos-y-garantias.md.
CREATE TABLE coberturas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    clase TEXT NOT NULL CHECK (clase IN ('contrato', 'garantia')),
    titulo TEXT NOT NULL,
    -- Quien responde: la empresa del contrato o la que da la garantía, que puede no ser la que vendió la máquina.
    proveedor_id INTEGER NOT NULL REFERENCES proveedores(id),
    -- El número que le da el proveedor.
    referencia TEXT NOT NULL DEFAULT '',
    estado TEXT NOT NULL DEFAULT 'vigente' CHECK (estado IN ('borrador', 'vigente', 'suspendida', 'terminada')),
    desde TEXT NOT NULL,
    -- NULL: sin fecha de fin.
    hasta TEXT,
    -- Se renueva sola cada estos meses. NULL: no se renueva.
    renueva_meses INTEGER CHECK (renueva_meses > 0),
    -- Días de antelación con los que hay que decir que no se renueva.
    preaviso_dias INTEGER NOT NULL DEFAULT 0,
    mano_obra INTEGER NOT NULL DEFAULT 1,
    repuestos INTEGER NOT NULL DEFAULT 0,
    desplazamiento INTEGER NOT NULL DEFAULT 0,
    incluye TEXT NOT NULL DEFAULT '',
    excluye TEXT NOT NULL DEFAULT '',
    -- Intervenciones que entran en cada periodo, y horas de uso de la máquina hasta las que cubre.
    max_intervenciones INTEGER,
    max_horas_uso REAL,
    cuota REAL,
    cuota_cada TEXT CHECK (cuota_cada IN ('mes', 'trimestre', 'anio', 'unica')),
    responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    CHECK (hasta IS NOT NULL OR renueva_meses IS NULL)
);
CREATE INDEX coberturas_org ON coberturas (organizacion_id, estado);
CREATE INDEX coberturas_proveedor ON coberturas (proveedor_id);
CREATE INDEX coberturas_responsable ON coberturas (responsable_id);

CREATE TABLE cobertura_activos (
    cobertura_id INTEGER NOT NULL REFERENCES coberturas(id) ON DELETE CASCADE,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    PRIMARY KEY (cobertura_id, activo_id)
);
CREATE INDEX cobertura_activos_activo ON cobertura_activos (activo_id);

CREATE TABLE cobertura_cambios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cobertura_id INTEGER NOT NULL REFERENCES coberturas(id) ON DELETE CASCADE,
    que TEXT NOT NULL,
    detalle TEXT NOT NULL DEFAULT '',
    motivo TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX cobertura_cambios_cobertura ON cobertura_cambios (cobertura_id);
CREATE INDEX cobertura_cambios_usuario ON cobertura_cambios (usuario_id);

-- Lo que se decidió en cada orden: con qué contrato o garantía se hace, entera o en parte, o por qué no se usa.
ALTER TABLE ordenes ADD COLUMN cobertura_id INTEGER REFERENCES coberturas(id);
ALTER TABLE ordenes ADD COLUMN cobertura_alcance TEXT CHECK (cobertura_alcance IN ('total', 'parcial', 'no'));
ALTER TABLE ordenes ADD COLUMN cobertura_motivo TEXT NOT NULL DEFAULT '';
CREATE INDEX ordenes_cobertura ON ordenes (cobertura_id);
