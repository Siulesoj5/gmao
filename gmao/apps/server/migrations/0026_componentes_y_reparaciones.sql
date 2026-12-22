-- Componentes montados: qué pieza lleva cada máquina, desde cuándo y con cuántas horas, y cuándo y por qué se quitó. De
-- ahí sale cuánto ha durado cada pieza: si se quitó por fallo, la vida es completa; si no, solo se sabe que duró al
-- menos eso (dato censurado, ISO 14224:2016 y IEC 61649:2008).
--
-- Tipo de reparación: qué se hizo con la pieza (actividades de mantenimiento de la ISO 14224:2016, anexo B). Solo al
-- sustituirla empieza de cero su vida. Los códigos son propios; SUS no se puede quitar porque el programa lo usa.
CREATE TABLE tipos_reparacion (
    codigo TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    activo INTEGER NOT NULL DEFAULT 1
);
INSERT INTO tipos_reparacion (codigo, nombre) VALUES
    ('SUS', 'Sustituir'),
    ('REP', 'Reparar'),
    ('AJU', 'Ajustar'),
    ('LIM', 'Limpiar o engrasar'),
    ('REV', 'Revisar sin cambiar nada');
ALTER TABLE ordenes ADD COLUMN tipo_reparacion TEXT REFERENCES tipos_reparacion(codigo);

CREATE TABLE componentes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    elemento_id INTEGER REFERENCES tax_elementos(id),
    repuesto_id INTEGER REFERENCES repuestos(id),
    nombre TEXT NOT NULL,
    -- El número de serie se queda en este programa: nunca se envía a la base global.
    numero_serie TEXT NOT NULL DEFAULT '',
    montado TEXT NOT NULL,
    -- Lo que marcaba el contador de la máquina al montarlo, y las horas que ya traía la pieza si no era nueva.
    horas_montaje REAL NOT NULL,
    horas_previas REAL NOT NULL DEFAULT 0,
    orden_montaje_id INTEGER REFERENCES ordenes(id),
    desmontado TEXT,
    horas_desmontaje REAL,
    -- 'fallo' | 'preventivo' | 'otro'
    motivo TEXT,
    orden_desmontaje_id INTEGER REFERENCES ordenes(id),
    notas TEXT NOT NULL DEFAULT '',
    creado_por INTEGER REFERENCES usuarios(id),
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX componentes_activo ON componentes (activo_id, desmontado);
CREATE INDEX componentes_repuesto ON componentes (repuesto_id);
CREATE INDEX componentes_elemento ON componentes (elemento_id);

-- Datos técnicos de rodamientos y husillos de bolas, del catálogo del fabricante. Medidas en mm y cargas en kN.
-- Con ellos se calcula la vida (ISO 281:2007 e ISO 3408-5:2006) y las frecuencias de defecto.
CREATE TABLE datos_rodamiento (
    repuesto_id INTEGER PRIMARY KEY REFERENCES repuestos(id) ON DELETE CASCADE,
    tipo TEXT NOT NULL,
    diametro_interior REAL NOT NULL,
    diametro_exterior REAL NOT NULL,
    ancho REAL,
    carga_dinamica REAL,
    carga_estatica REAL,
    carga_fatiga REAL,
    velocidad_limite REAL,
    elementos INTEGER,
    diametro_elemento REAL,
    diametro_paso REAL,
    angulo_contacto REAL NOT NULL DEFAULT 0
);
CREATE TABLE datos_husillo (
    repuesto_id INTEGER PRIMARY KEY REFERENCES repuestos(id) ON DELETE CASCADE,
    diametro_nominal REAL NOT NULL,
    paso REAL NOT NULL,
    diametro_bola REAL,
    vueltas_cargadas REAL,
    longitud_roscada REAL,
    clase_tolerancia INTEGER,
    carga_dinamica REAL,
    carga_estatica REAL,
    velocidad_limite REAL
);
