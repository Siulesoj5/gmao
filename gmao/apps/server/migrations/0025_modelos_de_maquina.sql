-- Modelos de máquina: lo que comparten todas las máquinas iguales (fabricante, clase, datos técnicos, repuestos y
-- planes). Es un catálogo común a toda la instalación, como los repuestos y las gamas. Al dar de alta una máquina se
-- elige su modelo y vienen puestos. Una máquina puede seguir sin modelo, con el fabricante y el modelo escritos.
CREATE TABLE modelos_maquina (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    fabricante TEXT NOT NULL,
    nombre TEXT NOT NULL,
    clase_id INTEGER NOT NULL REFERENCES tax_clases(id),
    potencia_kw REAL,
    tension_v REAL,
    masa_kg REAL,
    velocidad_max_rpm REAL,
    recorrido_x_mm REAL,
    recorrido_y_mm REAL,
    recorrido_z_mm REAL,
    presion_bar REAL,
    valor_reposicion REAL,
    notas TEXT NOT NULL DEFAULT '',
    activo INTEGER NOT NULL DEFAULT 1,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX modelos_maquina_unico ON modelos_maquina (lower(fabricante), lower(nombre));

CREATE TABLE modelo_repuestos (
    modelo_id INTEGER NOT NULL REFERENCES modelos_maquina(id) ON DELETE CASCADE,
    repuesto_id INTEGER NOT NULL REFERENCES repuestos(id),
    cantidad REAL NOT NULL DEFAULT 1,
    PRIMARY KEY (modelo_id, repuesto_id)
);

CREATE TABLE modelo_planes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    modelo_id INTEGER NOT NULL REFERENCES modelos_maquina(id) ON DELETE CASCADE,
    titulo TEXT NOT NULL,
    instrucciones TEXT NOT NULL DEFAULT '',
    especialidad TEXT NOT NULL DEFAULT '',
    frecuencia_tipo TEXT NOT NULL,
    frecuencia_valor REAL NOT NULL,
    gama_id INTEGER REFERENCES gamas(id)
);
CREATE INDEX modelo_planes_modelo ON modelo_planes (modelo_id);

ALTER TABLE activos ADD COLUMN modelo_id INTEGER REFERENCES modelos_maquina(id);
CREATE INDEX activos_modelo ON activos (modelo_id);
