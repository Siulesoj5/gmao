-- Lo que no sale como debe y cómo se arregla. Ver docs/ingenieria/adr/0053-no-conformidades.md.
CREATE TABLE no_conformidades (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    titulo TEXT NOT NULL,
    origen TEXT NOT NULL
        CHECK (origen IN ('trabajo', 'recepcion', 'proveedor', 'medicion', 'auditoria', 'cliente', 'otro')),
    detectada TEXT NOT NULL,
    descripcion TEXT NOT NULL,
    -- Qué se incumple y cómo se sabe.
    requisito TEXT NOT NULL,
    evidencia TEXT NOT NULL DEFAULT '',
    -- NULL: todavía no se ha valorado.
    gravedad TEXT CHECK (gravedad IN ('menor', 'mayor', 'critica')),
    activo_id INTEGER REFERENCES activos(id),
    orden_id INTEGER REFERENCES ordenes(id) ON DELETE SET NULL,
    proveedor_id INTEGER REFERENCES proveedores(id),
    -- Lo que se ha hecho nada más verlo, y a qué más puede afectar.
    contencion TEXT NOT NULL DEFAULT '',
    alcance TEXT NOT NULL DEFAULT '',
    disposicion TEXT
        CHECK (disposicion IN ('correccion', 'retrabajo', 'devolucion', 'desecho', 'concesion')),
    disposicion_detalle TEXT NOT NULL DEFAULT '',
    necesita_accion INTEGER CHECK (necesita_accion IN (0, 1)),
    necesita_motivo TEXT NOT NULL DEFAULT '',
    analisis_id INTEGER REFERENCES analisis(id) ON DELETE SET NULL,
    responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    fecha_objetivo TEXT,
    estado TEXT NOT NULL DEFAULT 'abierta' CHECK (estado IN ('abierta', 'cerrada', 'duplicada')),
    duplicada_de INTEGER REFERENCES no_conformidades(id),
    cerrada TEXT,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX no_conformidades_org ON no_conformidades (organizacion_id, estado);
CREATE INDEX no_conformidades_activo ON no_conformidades (activo_id);
CREATE INDEX no_conformidades_orden ON no_conformidades (orden_id);
CREATE INDEX no_conformidades_proveedor ON no_conformidades (proveedor_id);
CREATE INDEX no_conformidades_analisis ON no_conformidades (analisis_id);
CREATE INDEX no_conformidades_responsable ON no_conformidades (responsable_id);
CREATE INDEX no_conformidades_duplicada ON no_conformidades (duplicada_de);
CREATE INDEX no_conformidades_creado_por ON no_conformidades (creado_por);

CREATE TABLE no_conformidad_cambios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    no_conformidad_id INTEGER NOT NULL REFERENCES no_conformidades(id) ON DELETE CASCADE,
    que TEXT NOT NULL CHECK (que IN ('creada', 'cambiada', 'cerrada', 'reabierta', 'duplicada')),
    detalle TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX no_conformidad_cambios_nc ON no_conformidad_cambios (no_conformidad_id);
CREATE INDEX no_conformidad_cambios_usuario ON no_conformidad_cambios (usuario_id);

ALTER TABLE acciones ADD COLUMN no_conformidad_id INTEGER REFERENCES no_conformidades(id) ON DELETE CASCADE;
-- Cómo se sabrá si ha funcionado, escrito antes de hacerla.
ALTER TABLE acciones ADD COLUMN criterio TEXT NOT NULL DEFAULT '';
-- La primera fecha límite que tuvo, si se ha alargado, y por qué.
ALTER TABLE acciones ADD COLUMN fecha_original TEXT;
ALTER TABLE acciones ADD COLUMN prorroga_motivo TEXT NOT NULL DEFAULT '';
CREATE INDEX acciones_no_conformidad ON acciones (no_conformidad_id);
