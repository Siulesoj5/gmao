-- A qué más le pasa lo mismo, a qué perjudica y quién autoriza aceptarlo así.
-- Ver docs/ingenieria/adr/0136-alcance-de-no-conformidades.md.
CREATE TABLE no_conformidad_alcance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    no_conformidad_id INTEGER NOT NULL REFERENCES no_conformidades(id) ON DELETE CASCADE,
    tipo TEXT NOT NULL CHECK (tipo IN ('maquina', 'orden', 'aparato', 'lote', 'relacionada')),
    activo_id INTEGER REFERENCES activos(id),
    orden_id INTEGER REFERENCES ordenes(id) ON DELETE CASCADE,
    instrumento_id INTEGER REFERENCES instrumentos(id),
    relacionada_id INTEGER REFERENCES no_conformidades(id) ON DELETE CASCADE,
    texto TEXT NOT NULL DEFAULT '',
    -- NULL: todavía no se ha mirado. Las relacionadas no se miran.
    resultado TEXT CHECK (resultado IN ('afectado', 'bien')),
    nota TEXT NOT NULL DEFAULT '',
    revisado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    revisado TEXT,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    CHECK ((tipo = 'maquina') = (activo_id IS NOT NULL) AND (tipo = 'orden') = (orden_id IS NOT NULL)
        AND (tipo = 'aparato') = (instrumento_id IS NOT NULL) AND (tipo = 'relacionada') = (relacionada_id IS NOT NULL)
        AND (tipo = 'lote') = (texto <> ''))
);
-- Lo mismo no se apunta dos veces.
CREATE UNIQUE INDEX no_conformidad_alcance_una ON no_conformidad_alcance
    (no_conformidad_id, tipo, COALESCE(activo_id, orden_id, instrumento_id, relacionada_id, 0), texto);
CREATE INDEX no_conformidad_alcance_activo ON no_conformidad_alcance (activo_id);
CREATE INDEX no_conformidad_alcance_orden ON no_conformidad_alcance (orden_id);
CREATE INDEX no_conformidad_alcance_instrumento ON no_conformidad_alcance (instrumento_id);
CREATE INDEX no_conformidad_alcance_relacionada ON no_conformidad_alcance (relacionada_id);
CREATE INDEX no_conformidad_alcance_revisado_por ON no_conformidad_alcance (revisado_por);
CREATE INDEX no_conformidad_alcance_creado_por ON no_conformidad_alcance (creado_por);

-- NULL: nadie lo ha valorado, que no es lo mismo que «no perjudica».
ALTER TABLE no_conformidades ADD COLUMN impacto_seguridad TEXT CHECK (impacto_seguridad IN ('no', 'poco', 'mucho'));
ALTER TABLE no_conformidades ADD COLUMN impacto_ambiente TEXT CHECK (impacto_ambiente IN ('no', 'poco', 'mucho'));
ALTER TABLE no_conformidades ADD COLUMN impacto_produccion TEXT CHECK (impacto_produccion IN ('no', 'poco', 'mucho'));
ALTER TABLE no_conformidades ADD COLUMN impacto_coste TEXT CHECK (impacto_coste IN ('no', 'poco', 'mucho'));
ALTER TABLE no_conformidades ADD COLUMN impacto_calidad TEXT CHECK (impacto_calidad IN ('no', 'poco', 'mucho'));

-- Aceptar algo así: quién lo propone y quién lo autoriza.
ALTER TABLE no_conformidades ADD COLUMN propuesta_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE no_conformidades ADD COLUMN autorizada_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE no_conformidades ADD COLUMN autorizada TEXT;
CREATE INDEX no_conformidades_propuesta_por ON no_conformidades (propuesta_por);
CREATE INDEX no_conformidades_autorizada_por ON no_conformidades (autorizada_por);
