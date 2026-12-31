-- Expedientes de soporte e intervenciones técnicas de la plataforma. Ver docs/ingenieria/adr/0066-expedientes-de-soporte.md.
CREATE TABLE expedientes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones (id),
    tipo TEXT NOT NULL CHECK (tipo IN ('incidencia', 'problema', 'solicitud', 'consulta', 'mejora', 'seguridad', 'cambio', 'mantenimiento')),
    titulo TEXT NOT NULL,
    descripcion TEXT NOT NULL DEFAULT '',
    prioridad INTEGER NOT NULL CHECK (prioridad BETWEEN 1 AND 4),
    estado TEXT NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'en_curso', 'en_espera', 'resuelto', 'cerrado')),
    -- Dónde pasa: el módulo, la versión instalada y el entorno de la organización al abrirlo.
    modulo TEXT NOT NULL DEFAULT '',
    version TEXT NOT NULL,
    entorno TEXT NOT NULL,
    -- Intervenciones técnicas: en qué parte y de qué clase.
    ambito TEXT NOT NULL DEFAULT '',
    clase TEXT NOT NULL DEFAULT '',
    abierto_por INTEGER NOT NULL REFERENCES usuarios (id),
    asignado_id INTEGER REFERENCES usuarios (id),
    nivel INTEGER NOT NULL DEFAULT 1 CHECK (nivel BETWEEN 1 AND 3),
    problema_id INTEGER REFERENCES expedientes (id),
    vence_respuesta TEXT NOT NULL,
    vence_resolucion TEXT NOT NULL,
    respondido TEXT,
    resuelto TEXT,
    cerrado TEXT,
    causa_raiz TEXT NOT NULL DEFAULT '',
    solucion TEXT NOT NULL DEFAULT '',
    -- Lo que lo corrige: una versión, un cambio del código o una orden.
    correccion TEXT NOT NULL DEFAULT '',
    -- La solución sirve de conocimiento para otros (sin decir de quién era).
    conocimiento INTEGER NOT NULL DEFAULT 0 CHECK (conocimiento IN (0, 1)),
    creado TEXT NOT NULL,
    actualizado TEXT NOT NULL
);
CREATE INDEX expedientes_organizacion ON expedientes (organizacion_id, estado);
CREATE INDEX expedientes_plazos ON expedientes (estado, vence_resolucion);

-- Lo que pasa en cada expediente: mensajes, notas internas del soporte, evidencias y cambios. No se cambia ni se borra.
CREATE TABLE expediente_entradas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    expediente_id INTEGER NOT NULL REFERENCES expedientes (id),
    tipo TEXT NOT NULL CHECK (tipo IN ('mensaje', 'interna', 'evidencia', 'estado', 'asignacion', 'escalado')),
    texto TEXT NOT NULL,
    usuario_id INTEGER REFERENCES usuarios (id),
    creado TEXT NOT NULL
);
CREATE INDEX expediente_entradas_expediente ON expediente_entradas (expediente_id, id);
CREATE TRIGGER expediente_entradas_no_se_cambian BEFORE UPDATE ON expediente_entradas
BEGIN
    SELECT RAISE(ABORT, 'Lo apuntado en un expediente no se cambia');
END;
CREATE TRIGGER expediente_entradas_no_se_borran BEFORE DELETE ON expediente_entradas
BEGIN
    SELECT RAISE(ABORT, 'Lo apuntado en un expediente no se borra');
END;
