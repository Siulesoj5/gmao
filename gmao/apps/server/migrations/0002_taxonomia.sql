-- Taxonomía de fallos: ampliación de la ISO 14224 con los equipos de un taller de máquina herramienta.
-- Niveles: clase de equipo → subunidad → elemento mantenible (con su mecanismo de fallo esperado).
-- Las listas de modos, mecanismos, causas y métodos de detección siguen la estructura del anexo B de la ISO 14224:2016.
-- Las clases, subunidades y elementos son un BORRADOR (v0.1) que hay que validar con averías reales.

CREATE TABLE tax_clases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT NOT NULL UNIQUE,
    nombre TEXT NOT NULL
);

CREATE TABLE tax_subunidades (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    clase_id INTEGER NOT NULL REFERENCES tax_clases(id) ON DELETE CASCADE,
    codigo TEXT NOT NULL,
    nombre TEXT NOT NULL,
    UNIQUE (clase_id, codigo)
);

CREATE TABLE tax_elementos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    subunidad_id INTEGER NOT NULL REFERENCES tax_subunidades(id) ON DELETE CASCADE,
    codigo TEXT NOT NULL,
    nombre TEXT NOT NULL,
    -- Código de tax_mecanismos: la hipótesis de ingeniería, que luego se compara con los datos.
    mecanismo_esperado TEXT,
    UNIQUE (subunidad_id, codigo)
);

-- Modo de fallo: cómo se nota el fallo. Códigos de la ISO 14224.
CREATE TABLE tax_modos (codigo TEXT PRIMARY KEY, nombre TEXT NOT NULL);
-- Mecanismo de fallo: qué le ha pasado a la pieza.
CREATE TABLE tax_mecanismos (codigo TEXT PRIMARY KEY, grupo TEXT NOT NULL, nombre TEXT NOT NULL);
-- Causa del fallo.
CREATE TABLE tax_causas (codigo TEXT PRIMARY KEY, grupo TEXT NOT NULL, nombre TEXT NOT NULL);
-- Cómo se detectó.
CREATE TABLE tax_deteccion (codigo TEXT PRIMARY KEY, nombre TEXT NOT NULL);

INSERT INTO tax_modos (codigo, nombre) VALUES
    ('BRD', 'Rotura'),
    ('VIB', 'Vibración'),
    ('NOI', 'Ruido'),
    ('OHE', 'Sobrecalentamiento'),
    ('ELU', 'Fuga externa de fluido auxiliar (aire, aceite, taladrina)'),
    ('INL', 'Fuga interna'),
    ('FTS', 'No arranca cuando se pide'),
    ('STP', 'No para cuando se pide'),
    ('UST', 'Parada imprevista'),
    ('ERO', 'Funcionamiento errático'),
    ('PDE', 'Desviación de un parámetro (por ejemplo, pérdida de precisión)'),
    ('LOO', 'Rendimiento bajo'),
    ('AIR', 'Lectura anómala de un instrumento'),
    ('PLU', 'Obstrucción'),
    ('STD', 'Deficiencia estructural'),
    ('SER', 'Problemas menores en servicio'),
    ('OTH', 'Otro'),
    ('UNK', 'Desconocido');

INSERT INTO tax_mecanismos (codigo, grupo, nombre) VALUES
    ('1.1', 'Mecánico', 'Fuga'),
    ('1.2', 'Mecánico', 'Vibración'),
    ('1.3', 'Mecánico', 'Holgura o desalineación'),
    ('1.4', 'Mecánico', 'Deformación'),
    ('1.5', 'Mecánico', 'Aflojamiento'),
    ('1.6', 'Mecánico', 'Agarrotamiento'),
    ('2.1', 'Material', 'Cavitación'),
    ('2.2', 'Material', 'Corrosión'),
    ('2.3', 'Material', 'Erosión'),
    ('2.4', 'Material', 'Desgaste'),
    ('2.5', 'Material', 'Rotura'),
    ('2.6', 'Material', 'Fatiga'),
    ('2.7', 'Material', 'Sobrecalentamiento'),
    ('3.1', 'Instrumentación', 'Fallo de control o de un sensor'),
    ('4.1', 'Eléctrico', 'Cortocircuito'),
    ('4.2', 'Eléctrico', 'Circuito abierto'),
    ('4.3', 'Eléctrico', 'Sin alimentación o tensión defectuosa'),
    ('4.4', 'Eléctrico', 'Fallo de aislamiento o de tierra'),
    ('5.1', 'Influencia externa', 'Obstrucción'),
    ('5.2', 'Influencia externa', 'Contaminación (virutas, polvo, agua)'),
    ('5.3', 'Influencia externa', 'Otra influencia externa'),
    ('6.1', 'Varios', 'Sin causa encontrada'),
    ('6.2', 'Varios', 'Varios mecanismos a la vez'),
    ('6.3', 'Varios', 'Desconocido');

INSERT INTO tax_causas (codigo, grupo, nombre) VALUES
    ('1', 'Diseño', 'Diseño o selección inadecuados'),
    ('2', 'Fabricación o montaje', 'Defecto de fabricación o de montaje'),
    ('3.1', 'Operación o mantenimiento', 'Uso fuera de las condiciones de diseño'),
    ('3.2', 'Operación o mantenimiento', 'Error de operación'),
    ('3.3', 'Operación o mantenimiento', 'Error de mantenimiento'),
    ('3.4', 'Operación o mantenimiento', 'Desgaste esperado por el uso'),
    ('4', 'Gestión', 'Documentación, procedimientos u organización'),
    ('5', 'Varios', 'Otra o desconocida');

INSERT INTO tax_deteccion (codigo, nombre) VALUES
    ('PM', 'Mantenimiento preventivo'),
    ('FT', 'Prueba de funcionamiento'),
    ('IN', 'Inspección'),
    ('CMP', 'Medición periódica del estado (vibraciones, temperatura…)'),
    ('CMC', 'Monitorización continua del estado'),
    ('PI', 'Al afectar a la producción o a la práctica'),
    ('CO', 'Observación casual'),
    ('CM', 'Durante un mantenimiento correctivo'),
    ('OD', 'Al pedir que funcione'),
    ('OT', 'Otro');

-- Borrador de clases de equipo del taller.
INSERT INTO tax_clases (codigo, nombre) VALUES
    ('TOR', 'Torno'),
    ('FRE', 'Fresadora'),
    ('NEU', 'Instalación neumática');

INSERT INTO tax_subunidades (clase_id, codigo, nombre) VALUES
    ((SELECT id FROM tax_clases WHERE codigo = 'TOR'), 'BAN', 'Bancada y guías'),
    ((SELECT id FROM tax_clases WHERE codigo = 'TOR'), 'CAB', 'Cabezal y husillo'),
    ((SELECT id FROM tax_clases WHERE codigo = 'TOR'), 'TRA', 'Transmisión principal'),
    ((SELECT id FROM tax_clases WHERE codigo = 'TOR'), 'AVA', 'Ejes de avance'),
    ((SELECT id FROM tax_clases WHERE codigo = 'TOR'), 'TOP', 'Torreta o portaherramientas'),
    ((SELECT id FROM tax_clases WHERE codigo = 'TOR'), 'LUB', 'Lubricación'),
    ((SELECT id FROM tax_clases WHERE codigo = 'TOR'), 'REF', 'Refrigeración'),
    ((SELECT id FROM tax_clases WHERE codigo = 'TOR'), 'ELE', 'Control y sistema eléctrico'),
    ((SELECT id FROM tax_clases WHERE codigo = 'FRE'), 'CAB', 'Cabezal y husillo'),
    ((SELECT id FROM tax_clases WHERE codigo = 'FRE'), 'VEL', 'Caja de velocidades'),
    ((SELECT id FROM tax_clases WHERE codigo = 'FRE'), 'MES', 'Mesa y ejes'),
    ((SELECT id FROM tax_clases WHERE codigo = 'FRE'), 'LUB', 'Lubricación'),
    ((SELECT id FROM tax_clases WHERE codigo = 'FRE'), 'REF', 'Refrigeración'),
    ((SELECT id FROM tax_clases WHERE codigo = 'FRE'), 'ELE', 'Control y sistema eléctrico'),
    ((SELECT id FROM tax_clases WHERE codigo = 'NEU'), 'COM', 'Compresor'),
    ((SELECT id FROM tax_clases WHERE codigo = 'NEU'), 'TRA', 'Tratamiento del aire'),
    ((SELECT id FROM tax_clases WHERE codigo = 'NEU'), 'DIS', 'Distribución'),
    ((SELECT id FROM tax_clases WHERE codigo = 'NEU'), 'MAN', 'Mando'),
    ((SELECT id FROM tax_clases WHERE codigo = 'NEU'), 'ACT', 'Actuadores');

INSERT INTO tax_elementos (subunidad_id, codigo, nombre, mecanismo_esperado)
SELECT s.id, e.codigo, e.nombre, e.mecanismo
FROM (
    SELECT 'TOR' AS clase, 'CAB' AS sub, 'ROD' AS codigo, 'Rodamientos del husillo' AS nombre, '2.6' AS mecanismo
    UNION ALL SELECT 'TOR', 'TRA', 'COR', 'Correas y poleas', '2.4'
    UNION ALL SELECT 'TOR', 'TRA', 'MOT', 'Motor principal', '4.4'
    UNION ALL SELECT 'TOR', 'AVA', 'HUS', 'Husillo de bolas o de avance', '2.4'
    UNION ALL SELECT 'TOR', 'AVA', 'GUI', 'Guías y regletas', '2.4'
    UNION ALL SELECT 'TOR', 'LUB', 'BOM', 'Bomba de lubricación', '2.4'
    UNION ALL SELECT 'TOR', 'REF', 'BOM', 'Bomba de taladrina', '2.4'
    UNION ALL SELECT 'TOR', 'ELE', 'FDC', 'Finales de carrera', '5.2'
    UNION ALL SELECT 'FRE', 'CAB', 'ROD', 'Rodamientos del husillo', '2.6'
    UNION ALL SELECT 'FRE', 'VEL', 'ENG', 'Engranajes', '2.6'
    UNION ALL SELECT 'FRE', 'MES', 'HUS', 'Husillos de la mesa', '2.4'
    UNION ALL SELECT 'FRE', 'MES', 'GUI', 'Guías y regletas', '2.4'
    UNION ALL SELECT 'NEU', 'COM', 'VAL', 'Válvulas del compresor', '2.6'
    UNION ALL SELECT 'NEU', 'TRA', 'FIL', 'Filtros y purgadores', '5.2'
    UNION ALL SELECT 'NEU', 'DIS', 'RAC', 'Racores y tubos', '1.1'
    UNION ALL SELECT 'NEU', 'MAN', 'EVA', 'Electroválvulas', '2.4'
    UNION ALL SELECT 'NEU', 'ACT', 'CIL', 'Cilindros (juntas)', '2.4'
) AS e
JOIN tax_clases c ON c.codigo = e.clase
JOIN tax_subunidades s ON s.clase_id = c.id AND s.codigo = e.sub;
