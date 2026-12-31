-- Planes en borrador para comparar antes de cambiar nada. Ver docs/ingenieria/adr/0099-planes-en-borrador.md.
CREATE TABLE plan_borradores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    lunes TEXT NOT NULL,
    nombre TEXT NOT NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    -- Cuándo se llevó al plan. Vacío: sigue siendo un borrador.
    publicado TEXT,
    publicado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE INDEX plan_borradores_org ON plan_borradores (organizacion_id, lunes);
CREATE INDEX plan_borradores_creado_por ON plan_borradores (creado_por);
CREATE INDEX plan_borradores_publicado_por ON plan_borradores (publicado_por);

CREATE TABLE plan_borrador_ordenes (
    borrador_id INTEGER NOT NULL REFERENCES plan_borradores(id) ON DELETE CASCADE,
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    fecha TEXT,
    persona_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    -- Dónde estaba al moverla en el borrador, para saber si alguien la ha cambiado mientras tanto.
    de_fecha TEXT,
    de_persona_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    PRIMARY KEY (borrador_id, orden_id)
) WITHOUT ROWID;
CREATE INDEX plan_borrador_ordenes_orden ON plan_borrador_ordenes (orden_id);
CREATE INDEX plan_borrador_ordenes_persona ON plan_borrador_ordenes (persona_id);
CREATE INDEX plan_borrador_ordenes_de_persona ON plan_borrador_ordenes (de_persona_id);
