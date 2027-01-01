-- Cuánto cuesta la hora de cada persona desde cada fecha, y las horas que se pagan con recargo (extra, de noche, en
-- festivo). Ver docs/ingenieria/adr/0171-tarifas-y-recargos.md.
CREATE TABLE tarifas_persona (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    desde TEXT NOT NULL,
    -- NULL: desde ese día no se sabe.
    coste_hora REAL CHECK (coste_hora >= 0),
    -- Si se calculó: lo que cuesta al año a la empresa, entre las horas que trabaja de verdad.
    coste_anual REAL,
    horas_anuales REAL,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX tarifas_persona_usuario ON tarifas_persona (usuario_id, desde);
CREATE INDEX tarifas_persona_desde ON tarifas_persona (desde);
CREATE INDEX tarifas_persona_creado_por ON tarifas_persona (creado_por);
-- Lo que cuesta hoy valía ya antes de llevar las fechas.
INSERT INTO tarifas_persona (usuario_id, desde, coste_hora)
SELECT id, '2000-01-01', coste_hora FROM usuarios WHERE coste_hora IS NOT NULL;

CREATE TABLE clases_hora (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL,
    recargo_pct REAL NOT NULL CHECK (recargo_pct BETWEEN 0 AND 500),
    retirada INTEGER NOT NULL DEFAULT 0 CHECK (retirada IN (0, 1))
);
CREATE INDEX clases_hora_org ON clases_hora (organizacion_id);

-- El recargo se copia al apuntar las horas: cambiarlo después no cambia lo ya gastado.
ALTER TABLE orden_partes ADD COLUMN clase_hora_id INTEGER REFERENCES clases_hora(id) ON DELETE SET NULL;
ALTER TABLE orden_partes ADD COLUMN recargo_pct REAL NOT NULL DEFAULT 0;
CREATE INDEX orden_partes_clase_hora ON orden_partes (clase_hora_id);
