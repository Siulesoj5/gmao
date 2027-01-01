-- Lo que cuesta lo que sale mal (ADR 0188): las órdenes que se hicieron para arreglar una no conformidad y los gastos que
-- trajo. Cada orden es de una sola, para no contarla dos veces. Las que se pidieron desde ella ya se saben.
CREATE TABLE no_conformidad_ordenes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    no_conformidad_id INTEGER NOT NULL REFERENCES no_conformidades(id) ON DELETE CASCADE,
    orden_id INTEGER NOT NULL UNIQUE REFERENCES ordenes(id) ON DELETE CASCADE,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE INDEX no_conformidad_ordenes_nc ON no_conformidad_ordenes (no_conformidad_id);
CREATE INDEX no_conformidad_ordenes_creado_por ON no_conformidad_ordenes (creado_por);

ALTER TABLE cargos ADD COLUMN no_conformidad_id INTEGER REFERENCES no_conformidades(id) ON DELETE SET NULL;
CREATE INDEX cargos_no_conformidad ON cargos (no_conformidad_id);
