-- Esperas, continuaciones y documentos usados en una orden. Ver docs/ingenieria/adr/0035-seguimiento-de-ordenes.md.

-- La orden de la que viene, si termina lo que aquella dejó pendiente.
ALTER TABLE ordenes ADD COLUMN sigue_a INTEGER REFERENCES ordenes(id) ON DELETE SET NULL;
CREATE INDEX ordenes_sigue_a ON ordenes (sigue_a);

-- Cada vez que se para el trabajo. Sin `hasta`, sigue parado.
CREATE TABLE orden_esperas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    motivo TEXT NOT NULL,
    detalle TEXT NOT NULL DEFAULT '',
    desde TEXT NOT NULL,
    hasta TEXT,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE INDEX orden_esperas_orden ON orden_esperas (orden_id, id);

-- La revisión de cada documento que valía el día en que se empezó.
CREATE TABLE orden_documentos (
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    revision_id INTEGER NOT NULL REFERENCES documento_revisiones(id) ON DELETE CASCADE,
    PRIMARY KEY (orden_id, revision_id)
);
CREATE INDEX orden_documentos_revision ON orden_documentos (revision_id);
