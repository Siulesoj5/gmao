-- Maestro de codificación de averías editable desde la web, y especialidades, familias de repuestos y magnitudes
-- de medida como tablas maestras.

-- Un código que ya se ha usado no se borra (dejaría averías sin clasificar): se da de baja con activo = 0 y deja de
-- salir en los desplegables, pero las averías antiguas lo siguen enseñando.
ALTER TABLE tax_clases ADD COLUMN activo INTEGER NOT NULL DEFAULT 1;
ALTER TABLE tax_subunidades ADD COLUMN activo INTEGER NOT NULL DEFAULT 1;
ALTER TABLE tax_elementos ADD COLUMN activo INTEGER NOT NULL DEFAULT 1;
ALTER TABLE tax_modos ADD COLUMN activo INTEGER NOT NULL DEFAULT 1;
ALTER TABLE tax_mecanismos ADD COLUMN activo INTEGER NOT NULL DEFAULT 1;
ALTER TABLE tax_causas ADD COLUMN activo INTEGER NOT NULL DEFAULT 1;
ALTER TABLE tax_deteccion ADD COLUMN activo INTEGER NOT NULL DEFAULT 1;

-- Especialidades de técnicos y operadores (antes fijas en el código). Las seis primeras no cambian de código.
CREATE TABLE especialidades (
    codigo TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    activo INTEGER NOT NULL DEFAULT 1
);
INSERT INTO especialidades (codigo, nombre) VALUES
    ('mecanica', 'Mecánica'),
    ('electrica', 'Eléctrica'),
    ('automatizacion', 'Automatización'),
    ('neumatica_hidraulica', 'Neumática e hidráulica'),
    ('lubricacion', 'Lubricación'),
    ('general', 'General');

-- Familias de repuestos del almacén.
CREATE TABLE familias_repuesto (
    codigo TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    activo INTEGER NOT NULL DEFAULT 1
);
INSERT INTO familias_repuesto (codigo, nombre) VALUES
    ('ROD', 'Rodamientos'),
    ('TRA', 'Transmisión (correas, poleas, engranajes)'),
    ('GUI', 'Guiado lineal y husillos'),
    ('JUN', 'Juntas y retenes'),
    ('ELE', 'Material eléctrico'),
    ('ELO', 'Electrónica y control'),
    ('NEU', 'Neumática'),
    ('HID', 'Hidráulica'),
    ('LUB', 'Lubricantes y taladrinas'),
    ('FIL', 'Filtros'),
    ('TOR', 'Tornillería y fijaciones'),
    ('VAR', 'Varios');

-- Magnitudes que se miden en el mantenimiento basado en la condición (ISO 17359:2018, tabla A.1 de parámetros por
-- tipo de máquina): vibraciones, temperatura, presión, intensidad, ruido, aceite…
CREATE TABLE magnitudes (
    codigo TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    unidad TEXT NOT NULL,
    activo INTEGER NOT NULL DEFAULT 1
);
INSERT INTO magnitudes (codigo, nombre, unidad) VALUES
    ('VIBV', 'Vibración, velocidad eficaz', 'mm/s'),
    ('VIBA', 'Vibración, aceleración (envolvente)', 'g'),
    ('TEMP', 'Temperatura', '°C'),
    ('PRES', 'Presión', 'bar'),
    ('INT', 'Intensidad del motor', 'A'),
    ('AISL', 'Resistencia de aislamiento', 'MΩ'),
    ('RUIDO', 'Nivel sonoro', 'dB(A)'),
    ('HOLG', 'Holgura o juego', 'mm'),
    ('PART', 'Partículas en el aceite', 'ppm'),
    ('CAUD', 'Caudal', 'l/min'),
    ('ESP', 'Espesor', 'mm'),
    ('TIEMPO', 'Tiempo de ciclo o de maniobra', 's');

-- Parámetros de cada persona.
-- coste_hora: coste de una hora de trabajo, en euros, para el coste de mano de obra de las órdenes.
ALTER TABLE usuarios ADD COLUMN telefono TEXT NOT NULL DEFAULT '';
ALTER TABLE usuarios ADD COLUMN puesto TEXT NOT NULL DEFAULT '';
ALTER TABLE usuarios ADD COLUMN coste_hora REAL;
ALTER TABLE usuarios ADD COLUMN notas TEXT NOT NULL DEFAULT '';
