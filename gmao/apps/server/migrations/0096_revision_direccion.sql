-- Objetivos de calidad y revisión por la dirección. Ver docs/ingenieria/adr/0082-revision-por-la-direccion.md.

CREATE TABLE sgc_objetivos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    titulo TEXT NOT NULL,
    -- El código del catálogo de indicadores: de ahí sale cómo va, no se escribe a mano.
    indicador TEXT NOT NULL,
    meta REAL NOT NULL,
    -- Con cuántos meses hacia atrás se mide.
    meses INTEGER NOT NULL DEFAULT 12 CHECK (meses IN (3, 12)),
    plazo TEXT NOT NULL,
    como TEXT NOT NULL DEFAULT '',
    proceso_id INTEGER REFERENCES sgc_procesos(id),
    responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    estado TEXT NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'cumplido', 'no_cumplido', 'retirado')),
    -- Lo que valía al cerrarlo.
    valor_final REAL,
    cerrado TEXT,
    cerrado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    motivo TEXT NOT NULL DEFAULT '',
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX sgc_objetivos_org ON sgc_objetivos (organizacion_id, estado, plazo);
CREATE INDEX sgc_objetivos_proceso ON sgc_objetivos (proceso_id);
CREATE INDEX sgc_objetivos_responsable ON sgc_objetivos (responsable_id);
CREATE INDEX sgc_objetivos_cerrado_por ON sgc_objetivos (cerrado_por);
CREATE INDEX sgc_objetivos_creado_por ON sgc_objetivos (creado_por);

CREATE TABLE sgc_revisiones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    titulo TEXT NOT NULL,
    fecha TEXT NOT NULL,
    -- Lo que se repasa.
    desde TEXT NOT NULL,
    hasta TEXT NOT NULL,
    asistentes TEXT NOT NULL DEFAULT '',
    cambios TEXT NOT NULL DEFAULT '',
    clientes TEXT NOT NULL DEFAULT '',
    recursos TEXT NOT NULL DEFAULT '',
    mejoras TEXT NOT NULL DEFAULT '',
    decisiones TEXT NOT NULL DEFAULT '',
    proxima TEXT,
    responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    estado TEXT NOT NULL DEFAULT 'preparando' CHECK (estado IN ('preparando', 'cerrada', 'descartada')),
    -- Las cifras y los objetivos que se vieron ese día. NULL mientras se prepara: salen de los datos.
    foto TEXT CHECK (foto IS NULL OR json_valid(foto)),
    cerrada TEXT,
    cerrada_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    CHECK (desde <= hasta)
);
CREATE INDEX sgc_revisiones_org ON sgc_revisiones (organizacion_id, estado, fecha);
CREATE INDEX sgc_revisiones_responsable ON sgc_revisiones (responsable_id);
CREATE INDEX sgc_revisiones_cerrada_por ON sgc_revisiones (cerrada_por);
CREATE INDEX sgc_revisiones_creado_por ON sgc_revisiones (creado_por);

ALTER TABLE acciones ADD COLUMN sgc_revision_id INTEGER REFERENCES sgc_revisiones(id) ON DELETE CASCADE;
CREATE INDEX acciones_sgc_revision ON acciones (sgc_revision_id);
