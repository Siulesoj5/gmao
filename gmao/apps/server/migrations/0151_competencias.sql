-- Lo que sabe hacer cada persona, lo que se pide y su formación. Ver docs/ingenieria/adr/0087-competencias-y-formacion.md.
CREATE TABLE competencias (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    familia TEXT NOT NULL DEFAULT '',
    -- Lo que se ve hacer: «Alinea un acoplamiento con comparador».
    nombre TEXT NOT NULL,
    -- Cómo se comprueba y de dónde sale.
    criterios TEXT NOT NULL DEFAULT '',
    fuente TEXT NOT NULL DEFAULT '',
    -- 1: hace falta que la sepan hacer solas dos personas como poco.
    critica INTEGER NOT NULL DEFAULT 0 CHECK (critica IN (0, 1)),
    activa INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0, 1)),
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX competencias_organizacion ON competencias (organizacion_id);

-- Cada evaluación se conserva. Vale la última; si se retiró, la persona queda sin evaluar.
CREATE TABLE competencia_evaluaciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    competencia_id INTEGER NOT NULL REFERENCES competencias(id) ON DELETE CASCADE,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    -- 0: no sabe; 1: con ayuda; 2: sola; 3: experta; 4: puede enseñar.
    nivel INTEGER NOT NULL CHECK (nivel BETWEEN 0 AND 4),
    metodo TEXT NOT NULL CHECK (metodo IN ('observacion', 'prueba', 'experiencia', 'formacion', 'propia')),
    fecha TEXT NOT NULL,
    revisar TEXT CHECK (revisar > fecha),
    nota TEXT NOT NULL DEFAULT '',
    evaluador_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    retirada TEXT,
    retirada_motivo TEXT NOT NULL DEFAULT '',
    retirada_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX competencia_evaluaciones_competencia ON competencia_evaluaciones (competencia_id, usuario_id, fecha);
CREATE INDEX competencia_evaluaciones_usuario ON competencia_evaluaciones (usuario_id);
CREATE INDEX competencia_evaluaciones_evaluador ON competencia_evaluaciones (evaluador_id);
CREATE INDEX competencia_evaluaciones_retirada_por ON competencia_evaluaciones (retirada_por);

-- Perfiles de trabajo: qué se espera de quien hace ese trabajo. No dan permisos en el programa.
CREATE TABLE perfiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL,
    -- Código de una clasificación oficial, con su nombre y su año: «CNO-11 7401».
    clasificacion TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX perfiles_organizacion ON perfiles (organizacion_id);

CREATE TABLE perfil_personas (
    perfil_id INTEGER NOT NULL REFERENCES perfiles(id) ON DELETE CASCADE,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    PRIMARY KEY (perfil_id, usuario_id)
);
CREATE INDEX perfil_personas_usuario ON perfil_personas (usuario_id);

-- El nivel que se pide para un perfil, un tipo de máquina o una máquina: uno de los tres.
CREATE TABLE competencia_requisitos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    -- La clase de máquina es común a todas las organizaciones; el requisito es solo de la organización de la competencia.
    competencia_id INTEGER NOT NULL REFERENCES competencias(id) ON DELETE CASCADE,
    nivel INTEGER NOT NULL CHECK (nivel BETWEEN 1 AND 4),
    -- 1: sin él no se puede asignar la orden (en máquinas). 0: solo se enseña.
    obligatorio INTEGER NOT NULL DEFAULT 0 CHECK (obligatorio IN (0, 1)),
    perfil_id INTEGER REFERENCES perfiles(id) ON DELETE CASCADE,
    clase_id INTEGER REFERENCES tax_clases(id) ON DELETE CASCADE,
    activo_id INTEGER REFERENCES activos(id) ON DELETE CASCADE,
    CHECK ((perfil_id IS NOT NULL) + (clase_id IS NOT NULL) + (activo_id IS NOT NULL) = 1)
);
CREATE INDEX competencia_requisitos_competencia ON competencia_requisitos (competencia_id);
CREATE INDEX competencia_requisitos_perfil ON competencia_requisitos (perfil_id);
CREATE INDEX competencia_requisitos_clase ON competencia_requisitos (clase_id);
CREATE INDEX competencia_requisitos_activo ON competencia_requisitos (activo_id);

CREATE TABLE formaciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL,
    entidad TEXT NOT NULL DEFAULT '',
    modalidad TEXT NOT NULL CHECK (modalidad IN ('presencial', 'en_linea', 'puesto')),
    horas REAL CHECK (horas > 0),
    desde TEXT NOT NULL,
    hasta TEXT NOT NULL CHECK (hasta >= desde),
    creado_por_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX formaciones_organizacion ON formaciones (organizacion_id, desde);
CREATE INDEX formaciones_creado_por ON formaciones (creado_por_id);

CREATE TABLE formacion_personas (
    formacion_id INTEGER NOT NULL REFERENCES formaciones(id) ON DELETE CASCADE,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    resultado TEXT NOT NULL DEFAULT 'apuntada' CHECK (resultado IN ('apuntada', 'superada', 'no_superada', 'no_fue')),
    PRIMARY KEY (formacion_id, usuario_id)
);
CREATE INDEX formacion_personas_usuario ON formacion_personas (usuario_id);

CREATE TABLE formacion_competencias (
    formacion_id INTEGER NOT NULL REFERENCES formaciones(id) ON DELETE CASCADE,
    competencia_id INTEGER NOT NULL REFERENCES competencias(id) ON DELETE CASCADE,
    PRIMARY KEY (formacion_id, competencia_id)
);
CREATE INDEX formacion_competencias_competencia ON formacion_competencias (competencia_id);
