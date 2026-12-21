-- Dos tablas maestras más, para que los EPI de cada máquina y las unidades se elijan de una lista en lugar de
-- escribirse a mano. Las migraciones nunca se cambian una vez publicadas: se añade otra.

-- Equipos de protección individual. En la máquina se guardan sus nombres (activos.epis), separados por comas.
CREATE TABLE epis (
    codigo TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    normativa TEXT NOT NULL DEFAULT '',
    activo INTEGER NOT NULL DEFAULT 1
);
INSERT INTO epis (codigo, nombre, normativa) VALUES
    ('GAFAS', 'Gafas de seguridad', 'EN ISO 16321-1'),
    ('PANTALLA', 'Pantalla facial', 'EN ISO 16321-1'),
    ('SOLDADURA', 'Pantalla de soldadura', 'EN ISO 16321-2'),
    ('GUANTES-MEC', 'Guantes contra riesgos mecánicos', 'EN 388'),
    ('GUANTES-QUI', 'Guantes contra productos químicos', 'EN ISO 374-1'),
    ('GUANTES-ELE', 'Guantes aislantes', 'EN 60903'),
    ('CALZADO', 'Calzado de seguridad', 'EN ISO 20345'),
    ('CASCO', 'Casco de seguridad', 'EN 397'),
    ('AUDITIVA', 'Protección auditiva', 'EN 352'),
    ('MASCARILLA', 'Mascarilla autofiltrante', 'EN 149'),
    ('ARNES', 'Arnés anticaídas', 'EN 361');

-- Unidades de los repuestos y de las medidas de las gamas. Se guarda el símbolo («mm/s»), que es lo que se lee.
CREATE TABLE unidades (
    codigo TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    simbolo TEXT NOT NULL,
    activo INTEGER NOT NULL DEFAULT 1
);
INSERT INTO unidades (codigo, nombre, simbolo) VALUES
    ('UD', 'Unidad', 'ud'),
    ('JUEGO', 'Juego', 'juego'),
    ('CAJA', 'Caja', 'caja'),
    ('ROLLO', 'Rollo', 'rollo'),
    ('M', 'Metro', 'm'),
    ('MM', 'Milímetro', 'mm'),
    ('UM', 'Micrómetro', 'µm'),
    ('KG', 'Kilogramo', 'kg'),
    ('L', 'Litro', 'l'),
    ('BAR', 'Bar', 'bar'),
    ('GRADO-C', 'Grado Celsius', '°C'),
    ('MM-S', 'Milímetro por segundo', 'mm/s'),
    ('A', 'Amperio', 'A'),
    ('V', 'Voltio', 'V'),
    ('MOHM', 'Megaohmio', 'MΩ'),
    ('NM', 'Newton metro', 'N·m'),
    ('RPM', 'Revoluciones por minuto', 'rpm'),
    ('PORCIENTO', 'Tanto por ciento', '%');

-- Para contar dónde se usa cada unidad sin recorrer las tablas enteras.
CREATE INDEX repuestos_unidad ON repuestos (unidad);
CREATE INDEX gama_tareas_unidad ON gama_tareas (unidad);
