-- Cierre de una organización: cómo va, paso a paso. Ver docs/ingenieria/adr/0044-cierre-de-organizaciones.md.
-- Una fila por organización que se está cerrando (o se cerró). Cada paso guarda cuándo se hizo. Si se reactiva a
-- medio cerrar, la fila se quita; lo hecho queda en la auditoría.
-- conservar_hasta: fecha (AAAA-MM-DD) hasta la que se guardan sus datos; antes no se puede eliminar.
CREATE TABLE cierres (
    organizacion_id INTEGER PRIMARY KEY REFERENCES organizaciones(id),
    iniciado TEXT NOT NULL DEFAULT (datetime('now')),
    iniciado_por INTEGER REFERENCES usuarios(id),
    motivo TEXT NOT NULL,
    conservar_hasta TEXT NOT NULL,
    accesos_revocados TEXT,
    integraciones_paradas TEXT,
    exportacion_autorizada TEXT,
    exportacion_autorizada_por INTEGER REFERENCES usuarios(id),
    exportacion_motivo TEXT NOT NULL DEFAULT '',
    exportado TEXT
);
