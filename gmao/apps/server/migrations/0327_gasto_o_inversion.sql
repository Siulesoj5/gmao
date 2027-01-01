-- Trabajos que alargan la vida de una máquina o la mejoran y pueden contarse como inversión en vez de gasto. El programa
-- no lo decide: se propone y lo acepta quien lleva los costes. Ver docs/ingenieria/adr/0172-gasto-o-inversion.md.
CREATE TABLE orden_inversiones (
    orden_id INTEGER PRIMARY KEY REFERENCES ordenes(id) ON DELETE CASCADE,
    estado TEXT NOT NULL CHECK (estado IN ('propuesta', 'si', 'no')),
    motivo TEXT NOT NULL,
    propuesta TEXT NOT NULL,
    propuesta_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    respuesta TEXT NOT NULL DEFAULT '',
    decidida TEXT,
    decidida_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE INDEX orden_inversiones_propuesta_por ON orden_inversiones (propuesta_por);
CREATE INDEX orden_inversiones_decidida_por ON orden_inversiones (decidida_por);
CREATE INDEX orden_inversiones_estado ON orden_inversiones (estado);
-- Un gasto sin orden lo apunta quien lleva los costes, así que lo dice directamente.
ALTER TABLE cargos ADD COLUMN inversion INTEGER NOT NULL DEFAULT 0 CHECK (inversion IN (0, 1));
