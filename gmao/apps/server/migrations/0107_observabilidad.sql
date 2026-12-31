-- Observabilidad: métricas de las peticiones por hora, umbrales configurables y alertas enviadas.
-- Ver docs/ingenieria/adr/0067-observabilidad.md.

-- Una fila por hora (UTC, «2026-12-31 19:00») y grupo de rutas («ordenes», «expedientes»…; «sin_ruta» si no existe).
-- Solo cuentas y tiempos: ni quién, ni qué organización, ni qué datos. Se borran pasados 30 días.
CREATE TABLE metricas_peticiones (
    hora TEXT NOT NULL,
    grupo TEXT NOT NULL,
    peticiones INTEGER NOT NULL DEFAULT 0,
    -- Respuestas 5xx (fallos del servidor) y 4xx (peticiones rechazadas: permisos, datos, no existe).
    errores INTEGER NOT NULL DEFAULT 0,
    rechazadas INTEGER NOT NULL DEFAULT 0,
    -- Las que tardaron más de un segundo.
    lentas INTEGER NOT NULL DEFAULT 0,
    ms_total INTEGER NOT NULL DEFAULT 0,
    ms_max INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (hora, grupo)
) WITHOUT ROWID;

-- Lo que se cambia de los umbrales que trae el programa. Sin fila: los valores por defecto.
CREATE TABLE umbrales_observabilidad (
    metrica TEXT PRIMARY KEY,
    aviso REAL NOT NULL,
    critico REAL NOT NULL,
    activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
    -- A quién se avisa. Sin nadie: a quien gestiona los ajustes de la organización central.
    responsable_id INTEGER REFERENCES usuarios (id),
    cambiado TEXT NOT NULL,
    cambiado_por INTEGER REFERENCES usuarios (id)
);

-- Cada alerta enviada (y cada alerta de prueba), para el diagnóstico histórico. No se cambia ni se borra.
CREATE TABLE alertas_observabilidad (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    metrica TEXT NOT NULL,
    nivel TEXT NOT NULL CHECK (nivel IN ('aviso', 'critico', 'prueba')),
    valor REAL,
    umbral REAL,
    texto TEXT NOT NULL,
    avisados INTEGER NOT NULL,
    creada TEXT NOT NULL,
    pedida_por INTEGER REFERENCES usuarios (id),
    -- La misma métrica y nivel avisan una vez por hora. Las de prueba no llevan clave.
    clave TEXT UNIQUE
);
CREATE INDEX alertas_observabilidad_creada ON alertas_observabilidad (creada);
CREATE TRIGGER alertas_observabilidad_no_se_cambian BEFORE UPDATE ON alertas_observabilidad
BEGIN
    SELECT RAISE(ABORT, 'Las alertas enviadas no se cambian');
END;
CREATE TRIGGER alertas_observabilidad_no_se_borran BEFORE DELETE ON alertas_observabilidad
BEGIN
    SELECT RAISE(ABORT, 'Las alertas enviadas no se borran');
END;
