-- Objetivos de una máquina o de un sitio, y avisos que siguen abiertos hasta que el indicador vuelve a su objetivo.
-- Ver docs/ingenieria/adr/0125-objetivos-por-maquina.md.
-- Sin máquina ni sitio, el objetivo es de toda la organización, como hasta ahora.
ALTER TABLE indicador_objetivos ADD COLUMN activo_id INTEGER REFERENCES activos(id) ON DELETE CASCADE;
ALTER TABLE indicador_objetivos ADD COLUMN ubicacion_id INTEGER REFERENCES ubicaciones(id) ON DELETE CASCADE;
-- Cuántos meses seguidos lejos del objetivo hacen falta para avisar.
ALTER TABLE indicador_objetivos ADD COLUMN meses INTEGER NOT NULL DEFAULT 1 CHECK (meses BETWEEN 1 AND 12);
CREATE INDEX indicador_objetivos_activo ON indicador_objetivos (activo_id);
CREATE INDEX indicador_objetivos_ubicacion ON indicador_objetivos (ubicacion_id);

CREATE TABLE indicador_alertas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    indicador TEXT NOT NULL,
    -- Primer mes lejos de su objetivo y cuántos lleva.
    desde_mes TEXT NOT NULL,
    meses INTEGER NOT NULL DEFAULT 1,
    -- NULL: todavía no lleva los meses que hacen falta para avisar.
    avisada TEXT,
    reconocida TEXT,
    reconocida_por_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    nota TEXT NOT NULL DEFAULT '',
    -- El mes en que volvió a su objetivo.
    hasta_mes TEXT
);
-- Una sola abierta de cada indicador.
CREATE UNIQUE INDEX indicador_alertas_abierta ON indicador_alertas (organizacion_id, indicador) WHERE hasta_mes IS NULL;
CREATE INDEX indicador_alertas_reconocida_por ON indicador_alertas (reconocida_por_id);
