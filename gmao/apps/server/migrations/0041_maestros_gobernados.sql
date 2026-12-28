-- Maestros gobernados (ver docs/ingenieria/adr/0019-maestros-gobernados.md).
--
-- Las tablas maestras sencillas (especialidades, unidades, codificación de averías…) siguen con su código, su nombre y
-- su `activo`. Aquí se añade lo que las gobierna, aparte, para no tocar cada tabla:
-- - el estado de cada código (borrador, pendiente de validar, activo, suspendido, obsoleto o archivado), quién lo
--   propuso y quién lo validó, y por cuál se sustituye si se ha consolidado con otro;
-- - las extensiones locales: un código que solo ve una organización (y las de debajo);
-- - las correspondencias con los códigos de otros sistemas;
-- - los nombres en otros idiomas (el código no cambia);
-- - en las unidades, su magnitud física y cómo pasar a la unidad base del SI, para convertir.
--
-- Un código sin ficha está activo si `activo` = 1, y suspendido si no. `activo` vale 1 solo si el estado es «activo»,
-- así los desplegables y las comprobaciones de siempre no ofrecen lo pendiente, lo suspendido ni lo obsoleto.

-- lista: la clave de la tabla maestra en el programa (por ejemplo, «unidades» o «modos»).
CREATE TABLE maestro_fichas (
    lista TEXT NOT NULL,
    codigo TEXT NOT NULL,
    estado TEXT NOT NULL DEFAULT 'activo'
        CHECK (estado IN ('borrador', 'pendiente', 'activo', 'suspendido', 'obsoleto', 'archivado')),
    -- NULL: del catálogo común. Si no, extensión local de esa organización.
    organizacion_id INTEGER REFERENCES organizaciones(id),
    propuesto_por INTEGER REFERENCES usuarios(id),
    validado_por INTEGER REFERENCES usuarios(id),
    -- Consolidado: el código que se usa en su lugar. Las referencias que ya había no se cambian.
    sustituido_por TEXT,
    motivo TEXT NOT NULL DEFAULT '',
    actualizado TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (lista, codigo)
);
CREATE INDEX maestro_fichas_organizacion ON maestro_fichas (organizacion_id);

-- El código de un sistema externo (un ERP, la clasificación de un fabricante…) para un código propio. En cada sistema,
-- un código externo corresponde a un solo código propio, y cada código propio tiene uno por sistema.
CREATE TABLE maestro_codigos_externos (
    lista TEXT NOT NULL,
    codigo TEXT NOT NULL,
    sistema TEXT NOT NULL,
    codigo_externo TEXT NOT NULL,
    creado_por INTEGER REFERENCES usuarios(id),
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (lista, sistema, codigo_externo),
    UNIQUE (lista, codigo, sistema)
);

-- El nombre de un código en otro idioma (ISO 639-1). El código es el mismo en todos.
CREATE TABLE maestro_traducciones (
    lista TEXT NOT NULL,
    codigo TEXT NOT NULL,
    idioma TEXT NOT NULL,
    nombre TEXT NOT NULL,
    PRIMARY KEY (lista, codigo, idioma)
);

-- Magnitud física de cada unidad y cómo pasar a la unidad base de esa magnitud (la del SI):
--   valor en la base = valor × factor + desplazamiento.
-- Sin factor (cantidades como «unidad» o «caja»), solo se convierte a sí misma.
-- Factores del Sistema Internacional (BIPM, «Le Système international d'unités», 9.ª ed., 2019): mili = 10⁻³,
-- micro = 10⁻⁶, kilo = 10³, mega = 10⁶; 1 bar = 10⁵ Pa; 1 l = 10⁻³ m³; T(K) = t(°C) + 273,15.
ALTER TABLE unidades ADD COLUMN dimension TEXT NOT NULL DEFAULT 'cantidad';
ALTER TABLE unidades ADD COLUMN factor REAL;
ALTER TABLE unidades ADD COLUMN desplazamiento REAL NOT NULL DEFAULT 0;

UPDATE unidades SET dimension = 'longitud', factor = 1 WHERE codigo = 'M';
UPDATE unidades SET dimension = 'longitud', factor = 0.001 WHERE codigo = 'MM';
UPDATE unidades SET dimension = 'longitud', factor = 0.000001 WHERE codigo = 'UM';
UPDATE unidades SET dimension = 'masa', factor = 1 WHERE codigo = 'KG';
UPDATE unidades SET dimension = 'volumen', factor = 0.001 WHERE codigo = 'L';
UPDATE unidades SET dimension = 'presion', factor = 100000 WHERE codigo = 'BAR';
UPDATE unidades SET dimension = 'temperatura', factor = 1, desplazamiento = 273.15 WHERE codigo = 'GRADO-C';
UPDATE unidades SET dimension = 'velocidad', factor = 0.001 WHERE codigo = 'MM-S';
UPDATE unidades SET dimension = 'corriente', factor = 1 WHERE codigo = 'A';
UPDATE unidades SET dimension = 'tension', factor = 1 WHERE codigo = 'V';
UPDATE unidades SET dimension = 'resistencia', factor = 1000000 WHERE codigo = 'MOHM';
UPDATE unidades SET dimension = 'par', factor = 1 WHERE codigo = 'NM';
UPDATE unidades SET dimension = 'giro', factor = 1 WHERE codigo = 'RPM';
UPDATE unidades SET dimension = 'proporcion', factor = 0.01 WHERE codigo = 'PORCIENTO';

-- Unas cuantas más, para poder convertir entre las de cada magnitud. Si ya hay una con el mismo código o símbolo, se
-- deja la que hay.
-- (Una sentencia por unidad: D1 no admite tantos SELECT unidos con UNION.)
INSERT INTO unidades (codigo, nombre, simbolo, dimension, factor, desplazamiento)
SELECT 'CM', 'Centímetro', 'cm', 'longitud', 0.01, 0
WHERE NOT EXISTS (SELECT 1 FROM unidades WHERE codigo = 'CM' OR simbolo = 'cm');
INSERT INTO unidades (codigo, nombre, simbolo, dimension, factor, desplazamiento)
SELECT 'G', 'Gramo', 'g', 'masa', 0.001, 0
WHERE NOT EXISTS (SELECT 1 FROM unidades WHERE codigo = 'G' OR simbolo = 'g');
INSERT INTO unidades (codigo, nombre, simbolo, dimension, factor, desplazamiento)
SELECT 'ML', 'Mililitro', 'ml', 'volumen', 0.000001, 0
WHERE NOT EXISTS (SELECT 1 FROM unidades WHERE codigo = 'ML' OR simbolo = 'ml');
INSERT INTO unidades (codigo, nombre, simbolo, dimension, factor, desplazamiento)
SELECT 'KPA', 'Kilopascal', 'kPa', 'presion', 1000, 0
WHERE NOT EXISTS (SELECT 1 FROM unidades WHERE codigo = 'KPA' OR simbolo = 'kPa');
INSERT INTO unidades (codigo, nombre, simbolo, dimension, factor, desplazamiento)
SELECT 'K', 'Kelvin', 'K', 'temperatura', 1, 0
WHERE NOT EXISTS (SELECT 1 FROM unidades WHERE codigo = 'K' OR simbolo = 'K');
INSERT INTO unidades (codigo, nombre, simbolo, dimension, factor, desplazamiento)
SELECT 'M-S', 'Metro por segundo', 'm/s', 'velocidad', 1, 0
WHERE NOT EXISTS (SELECT 1 FROM unidades WHERE codigo = 'M-S' OR simbolo = 'm/s');
