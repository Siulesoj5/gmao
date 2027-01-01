-- Avisos que se dejan para más tarde, y los que cada persona no quiere en la campana.
-- Ver docs/ingenieria/adr/0127-avisos-para-mas-tarde.md.
-- Hasta entonces no sale en la campana; después vuelve sin leer.
ALTER TABLE notificaciones ADD COLUMN aplazada_hasta TEXT;
ALTER TABLE notificaciones ADD COLUMN aplazada_motivo TEXT NOT NULL DEFAULT '';

-- Los tipos de aviso que una persona no quiere en la campana. Siguen en su lista de avisos.
CREATE TABLE notificacion_silencios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    tipo TEXT NOT NULL
);
CREATE UNIQUE INDEX notificacion_silencios_unico ON notificacion_silencios (usuario_id, tipo);
