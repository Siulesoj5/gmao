-- Leyes, normas y requisitos que se aplican, con sus versiones. Ver docs/ingenieria/adr/0094-normas-y-requisitos.md.
CREATE TABLE normas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    -- En una ley, quien prepara una versión no la aprueba.
    origen TEXT NOT NULL CHECK (origen IN ('ley', 'norma', 'cliente', 'fabricante', 'propio')),
    codigo TEXT NOT NULL,
    titulo TEXT NOT NULL,
    -- Dónde rige: «Unión Europea», «España», «Cataluña».
    ambito TEXT NOT NULL DEFAULT '',
    -- Por qué nos toca y a qué.
    aplica TEXT NOT NULL DEFAULT '',
    responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    -- Cada cuántos meses se mira si sigue valiendo.
    cada_meses INTEGER NOT NULL DEFAULT 12 CHECK (cada_meses BETWEEN 1 AND 60),
    -- El primer día en que ya no se aplica.
    retirada TEXT,
    retirada_motivo TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (organizacion_id, codigo)
);
CREATE INDEX normas_responsable ON normas (responsable_id);

-- Vale la aprobada que ha empezado más tarde. Lo aprobado no se cambia.
CREATE TABLE norma_versiones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    norma_id INTEGER NOT NULL REFERENCES normas(id) ON DELETE CASCADE,
    -- La edición o la última modificación: «2010», «texto consolidado de 23/12/2023».
    edicion TEXT NOT NULL,
    enlace TEXT NOT NULL DEFAULT '',
    apartados TEXT NOT NULL DEFAULT '',
    cambios TEXT NOT NULL DEFAULT '',
    -- Qué hay que hacer en la organización por este cambio.
    impacto TEXT NOT NULL DEFAULT '',
    desde TEXT NOT NULL,
    preparada_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    aprobada TEXT,
    aprobada_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX norma_versiones_norma ON norma_versiones (norma_id, desde);
CREATE UNIQUE INDEX norma_versiones_abierta ON norma_versiones (norma_id) WHERE aprobada IS NULL;
CREATE INDEX norma_versiones_preparada_por ON norma_versiones (preparada_por);
CREATE INDEX norma_versiones_aprobada_por ON norma_versiones (aprobada_por);

-- Cada vez que alguien mira en la fuente oficial si sigue igual.
CREATE TABLE norma_comprobaciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    norma_id INTEGER NOT NULL REFERENCES normas(id) ON DELETE CASCADE,
    fecha TEXT NOT NULL,
    nota TEXT NOT NULL,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX norma_comprobaciones_norma ON norma_comprobaciones (norma_id, fecha);
CREATE INDEX norma_comprobaciones_usuario ON norma_comprobaciones (usuario_id);

-- A qué afecta. Cada fila lleva una cosa.
CREATE TABLE norma_alcances (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    norma_id INTEGER NOT NULL REFERENCES normas(id) ON DELETE CASCADE,
    activo_id INTEGER REFERENCES activos(id) ON DELETE CASCADE,
    clase_id INTEGER REFERENCES tax_clases(id) ON DELETE CASCADE,
    documento_id INTEGER REFERENCES documentos(id) ON DELETE CASCADE,
    habilitacion TEXT REFERENCES tipos_habilitacion(codigo),
    inspeccion TEXT REFERENCES tipos_inspeccion(codigo),
    CHECK ((activo_id IS NOT NULL) + (clase_id IS NOT NULL) + (documento_id IS NOT NULL)
        + (habilitacion IS NOT NULL) + (inspeccion IS NOT NULL) = 1)
);
CREATE INDEX norma_alcances_norma ON norma_alcances (norma_id);
CREATE INDEX norma_alcances_activo ON norma_alcances (activo_id);
CREATE INDEX norma_alcances_clase ON norma_alcances (clase_id);
CREATE INDEX norma_alcances_documento ON norma_alcances (documento_id);
CREATE INDEX norma_alcances_habilitacion ON norma_alcances (habilitacion);
CREATE INDEX norma_alcances_inspeccion ON norma_alcances (inspeccion);
CREATE INDEX IF NOT EXISTS planes_tipo_inspeccion ON planes (tipo_inspeccion);
