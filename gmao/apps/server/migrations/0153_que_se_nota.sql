-- Lo que se nota en la máquina, elegido de una lista, y quién y cómo avisó. Ver docs/ingenieria/adr/0089-que-se-nota.md.
CREATE TABLE sintomas (
    codigo TEXT PRIMARY KEY,
    grupo TEXT NOT NULL,
    nombre TEXT NOT NULL,
    activo INTEGER NOT NULL DEFAULT 1
);
INSERT INTO sintomas (codigo, grupo, nombre) VALUES
    ('RUI', 'Mecánica', 'Ruido raro'),
    ('VIB', 'Mecánica', 'Vibra mucho'),
    ('HOL', 'Mecánica', 'Tiene holgura'),
    ('ATA', 'Mecánica', 'Se atasca o va duro'),
    ('ROT', 'Mecánica', 'Algo roto o suelto'),
    ('ACE', 'Hidráulica', 'Pierde aceite'),
    ('PRE', 'Hidráulica', 'Le falta presión'),
    ('AIR', 'Neumática', 'Fuga de aire'),
    ('AGU', 'Instalaciones', 'Pierde agua o refrigerante'),
    ('CAL', 'General', 'Se calienta'),
    ('OLO', 'Eléctrica', 'Huele a quemado o echa humo'),
    ('ARR', 'Eléctrica', 'No arranca'),
    ('PAR', 'Eléctrica', 'Se para sola'),
    ('SAL', 'Eléctrica', 'Salta el diferencial o el magnetotérmico'),
    ('ALA', 'Automatización', 'Alarma en el control'),
    ('SEN', 'Automatización', 'No detecta la pieza o la posición'),
    ('MED', 'General', 'Medidas fuera de tolerancia'),
    ('LEN', 'General', 'Va más lenta de lo normal'),
    ('SEG', 'Seguridad', 'Falla una protección o una seta de emergencia');

-- Lo que eligió quien avisó y lo que ha comprobado mantenimiento se guardan por separado.
CREATE TABLE orden_sintomas (
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    sintoma TEXT NOT NULL REFERENCES sintomas(codigo) ON UPDATE CASCADE,
    de TEXT NOT NULL CHECK (de IN ('aviso', 'taller')),
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (orden_id, de, sintoma)
);
CREATE INDEX orden_sintomas_sintoma ON orden_sintomas (sintoma);
CREATE INDEX orden_sintomas_usuario ON orden_sintomas (usuario_id);

-- Otras máquinas a las que les pasa lo mismo, además de la de la orden.
CREATE TABLE orden_maquinas (
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    PRIMARY KEY (orden_id, activo_id)
);
CREATE INDEX orden_maquinas_activo ON orden_maquinas (activo_id);

CREATE TABLE orden_avisos (
    orden_id INTEGER PRIMARY KEY REFERENCES ordenes(id) ON DELETE CASCADE,
    alarma TEXT NOT NULL DEFAULT '',
    -- A qué afecta, separado por comas: seguridad, ambiente, produccion, calidad, servicio, energia.
    impacto TEXT NOT NULL DEFAULT '',
    -- Cuando lo apunta otra persona: cómo le avisaron y quién, si no tiene cuenta.
    canal TEXT NOT NULL DEFAULT '' CHECK (canal IN ('', 'telefono', 'de_palabra', 'correo')),
    quien TEXT NOT NULL DEFAULT '',
    apuntado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE INDEX orden_avisos_apuntado ON orden_avisos (apuntado_por);
