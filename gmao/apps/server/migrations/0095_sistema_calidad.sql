-- Cómo trabaja la organización: sus procesos, lo que tiene que cumplir y lo que puede salir mal o bien.
-- Ver docs/ingenieria/adr/0081-sistema-de-calidad.md.

-- Qué abarca el sistema de calidad. No se cambia: cada cambio es otra fila.
CREATE TABLE sgc_alcances (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    alcance TEXT NOT NULL,
    centros TEXT NOT NULL DEFAULT '',
    -- Qué se deja fuera, y por qué.
    exclusiones TEXT NOT NULL DEFAULT '',
    desde TEXT NOT NULL,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX sgc_alcances_org ON sgc_alcances (organizacion_id, desde);
CREATE INDEX sgc_alcances_creado_por ON sgc_alcances (creado_por);

CREATE TABLE sgc_procesos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    nombre TEXT NOT NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('direccion', 'principal', 'apoyo')),
    para_que TEXT NOT NULL DEFAULT '',
    entradas TEXT NOT NULL DEFAULT '',
    salidas TEXT NOT NULL DEFAULT '',
    recursos TEXT NOT NULL DEFAULT '',
    -- La formación que hace falta.
    habilitacion TEXT REFERENCES tipos_habilitacion(codigo),
    responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    retirado INTEGER NOT NULL DEFAULT 0 CHECK (retirado IN (0, 1)),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (organizacion_id, nombre)
);
CREATE INDEX sgc_procesos_habilitacion ON sgc_procesos (habilitacion);
CREATE INDEX sgc_procesos_responsable ON sgc_procesos (responsable_id);
CREATE INDEX sgc_procesos_creado_por ON sgc_procesos (creado_por);

-- Qué le da un proceso a otro.
CREATE TABLE sgc_proceso_enlaces (
    de_id INTEGER NOT NULL REFERENCES sgc_procesos(id) ON DELETE CASCADE,
    a_id INTEGER NOT NULL REFERENCES sgc_procesos(id) ON DELETE CASCADE,
    que TEXT NOT NULL,
    PRIMARY KEY (de_id, a_id),
    CHECK (de_id <> a_id)
);
CREATE INDEX sgc_proceso_enlaces_a ON sgc_proceso_enlaces (a_id);

-- Sus procedimientos: están en Documentos, con sus revisiones.
CREATE TABLE sgc_proceso_documentos (
    proceso_id INTEGER NOT NULL REFERENCES sgc_procesos(id) ON DELETE CASCADE,
    documento_id INTEGER NOT NULL REFERENCES documentos(id) ON DELETE CASCADE,
    PRIMARY KEY (proceso_id, documento_id)
);
CREATE INDEX sgc_proceso_documentos_documento ON sgc_proceso_documentos (documento_id);

CREATE TABLE sgc_requisitos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    que TEXT NOT NULL,
    origen TEXT NOT NULL CHECK (origen IN ('cliente', 'fabricante', 'organizacion', 'norma')),
    -- De dónde sale: el contrato, el manual o la norma, con su edición.
    fuente TEXT NOT NULL,
    edicion TEXT NOT NULL DEFAULT '',
    desde TEXT,
    hasta TEXT,
    aplica INTEGER NOT NULL DEFAULT 1 CHECK (aplica IN (0, 1)),
    -- Cómo se cumple o, si no aplica, por qué no.
    como TEXT NOT NULL DEFAULT '',
    proceso_id INTEGER REFERENCES sgc_procesos(id),
    responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    revisar TEXT,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX sgc_requisitos_org ON sgc_requisitos (organizacion_id, revisar);
CREATE INDEX sgc_requisitos_proceso ON sgc_requisitos (proceso_id);
CREATE INDEX sgc_requisitos_responsable ON sgc_requisitos (responsable_id);
CREATE INDEX sgc_requisitos_creado_por ON sgc_requisitos (creado_por);

CREATE TABLE sgc_riesgos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    tipo TEXT NOT NULL CHECK (tipo IN ('riesgo', 'oportunidad')),
    titulo TEXT NOT NULL,
    descripcion TEXT NOT NULL DEFAULT '',
    proceso_id INTEGER REFERENCES sgc_procesos(id),
    responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    revisar TEXT,
    cerrado TEXT,
    cerrado_motivo TEXT NOT NULL DEFAULT '',
    cerrado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX sgc_riesgos_org ON sgc_riesgos (organizacion_id, cerrado, revisar);
CREATE INDEX sgc_riesgos_proceso ON sgc_riesgos (proceso_id);
CREATE INDEX sgc_riesgos_responsable ON sgc_riesgos (responsable_id);
CREATE INDEX sgc_riesgos_cerrado_por ON sgc_riesgos (cerrado_por);
CREATE INDEX sgc_riesgos_creado_por ON sgc_riesgos (creado_por);

-- Cada vez que se valora queda apuntada. Vale la última.
CREATE TABLE sgc_riesgo_valoraciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    riesgo_id INTEGER NOT NULL REFERENCES sgc_riesgos(id) ON DELETE CASCADE,
    probabilidad INTEGER NOT NULL CHECK (probabilidad BETWEEN 1 AND 5),
    impacto INTEGER NOT NULL CHECK (impacto BETWEEN 1 AND 5),
    -- Con los límites de ese día: si se cambian, lo ya valorado no cambia.
    nivel TEXT NOT NULL CHECK (nivel IN ('bajo', 'medio', 'alto')),
    motivo TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX sgc_riesgo_valoraciones_riesgo ON sgc_riesgo_valoraciones (riesgo_id, id);
CREATE INDEX sgc_riesgo_valoraciones_usuario ON sgc_riesgo_valoraciones (usuario_id);

ALTER TABLE acciones ADD COLUMN sgc_riesgo_id INTEGER REFERENCES sgc_riesgos(id) ON DELETE CASCADE;
CREATE INDEX acciones_sgc_riesgo ON acciones (sgc_riesgo_id);

-- Qué cubre un certificado: no todo lo que hace la organización tiene por qué estar dentro.
ALTER TABLE reconocimientos ADD COLUMN alcance TEXT NOT NULL DEFAULT '';
