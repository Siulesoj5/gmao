-- AMFE: qué puede fallar, qué pasaría, y qué se hace antes de que pase. Ver docs/ingenieria/adr/0077-amfe.md.

-- Con qué se puntúa. Cada cambio es otra versión, y lo ya hecho se queda con la suya.
CREATE TABLE amfe_escalas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    numero INTEGER NOT NULL,
    -- {gravedad: [{valor, texto}], frecuencia: [...], deteccion: [...], limite_npr, limite_gravedad}
    escala TEXT NOT NULL CHECK (json_valid(escala)),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (organizacion_id, numero)
);
CREATE INDEX amfe_escalas_creado_por ON amfe_escalas (creado_por);

CREATE TABLE amfes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    titulo TEXT NOT NULL,
    alcance TEXT NOT NULL DEFAULT '',
    -- De una máquina, de todas las de una clase o, si no se dice ninguna, de una forma de trabajar.
    activo_id INTEGER REFERENCES activos(id) ON DELETE CASCADE,
    clase_id INTEGER REFERENCES tax_clases(id),
    responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    -- NULL: la que trae el programa.
    escala_id INTEGER REFERENCES amfe_escalas(id),
    revisar TEXT,
    retirado INTEGER NOT NULL DEFAULT 0 CHECK (retirado IN (0, 1)),
    -- NULL: sin aprobar, o con cambios de después.
    aprobado TEXT,
    aprobado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    CHECK (activo_id IS NULL OR clase_id IS NULL)
);
CREATE INDEX amfes_org ON amfes (organizacion_id, retirado);
CREATE INDEX amfes_activo ON amfes (activo_id);
CREATE INDEX amfes_clase ON amfes (clase_id);
CREATE INDEX amfes_responsable ON amfes (responsable_id);
CREATE INDEX amfes_escala ON amfes (escala_id);
CREATE INDEX amfes_aprobado_por ON amfes (aprobado_por);
CREATE INDEX amfes_creado_por ON amfes (creado_por);

CREATE TABLE amfe_filas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    amfe_id INTEGER NOT NULL REFERENCES amfes(id) ON DELETE CASCADE,
    elemento_id INTEGER REFERENCES tax_elementos(id),
    funcion TEXT NOT NULL,
    fallo TEXT NOT NULL,
    efecto TEXT NOT NULL,
    causa TEXT NOT NULL DEFAULT '',
    control TEXT NOT NULL DEFAULT '',
    gravedad INTEGER NOT NULL,
    frecuencia INTEGER NOT NULL,
    deteccion INTEGER NOT NULL,
    -- Por qué se deja así aunque pase del límite.
    aceptado TEXT NOT NULL DEFAULT '',
    retirada INTEGER NOT NULL DEFAULT 0 CHECK (retirada IN (0, 1)),
    valorada TEXT NOT NULL DEFAULT (datetime('now')),
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX amfe_filas_amfe ON amfe_filas (amfe_id, retirada);
CREATE INDEX amfe_filas_elemento ON amfe_filas (elemento_id);

-- Todas las veces que se ha puntuado. No se cambian.
CREATE TABLE amfe_valoraciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    fila_id INTEGER NOT NULL REFERENCES amfe_filas(id) ON DELETE CASCADE,
    gravedad INTEGER NOT NULL,
    frecuencia INTEGER NOT NULL,
    deteccion INTEGER NOT NULL,
    motivo TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX amfe_valoraciones_fila ON amfe_valoraciones (fila_id);
CREATE INDEX amfe_valoraciones_usuario ON amfe_valoraciones (usuario_id);

ALTER TABLE acciones ADD COLUMN amfe_fila_id INTEGER REFERENCES amfe_filas(id) ON DELETE CASCADE;
CREATE INDEX acciones_amfe_fila ON acciones (amfe_fila_id);
