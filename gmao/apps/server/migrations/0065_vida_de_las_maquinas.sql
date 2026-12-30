-- Vida de cada máquina: lo que le pasa (traslados, bajas, cambios de código…) con su fecha y su motivo, y los códigos que
-- ha tenido. Ver docs/ingenieria/adr/0026-vida-de-las-maquinas.md.

-- Sube con cada cambio de la ficha, para no pisar el de otra persona.
ALTER TABLE activos ADD COLUMN version INTEGER NOT NULL DEFAULT 1;

-- `fecha`: cuándo pasó; `creado`: cuándo se apuntó. `antes` y `despues` se guardan como texto, tal como se leían ese día.
CREATE TABLE activo_eventos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    tipo TEXT NOT NULL,
    fecha TEXT NOT NULL,
    antes TEXT NOT NULL DEFAULT '',
    despues TEXT NOT NULL DEFAULT '',
    motivo TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX activo_eventos_activo ON activo_eventos (activo_id, fecha);

-- Los códigos que ya no usa: su etiqueta QR sigue llevando a ella y no se le dan a otra.
CREATE TABLE activo_alias (
    codigo TEXT PRIMARY KEY COLLATE NOCASE,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    hasta TEXT NOT NULL
) WITHOUT ROWID;
CREATE INDEX activo_alias_activo ON activo_alias (activo_id);
