-- Plazos por especialidad, tope para las máquinas críticas y esperas que paran el plazo.
-- Ver docs/ingenieria/adr/0092-reglas-de-atencion.md.

-- En una máquina de criticidad A, la prioridad propuesta no pasa de este número. Vacío: la criticidad no cuenta.
ALTER TABLE politicas_atencion ADD COLUMN tope_a INTEGER CHECK (tope_a BETWEEN 1 AND 4);
-- Los motivos de espera que paran el plazo de resolver, separados por comas.
ALTER TABLE politicas_atencion ADD COLUMN pausan TEXT NOT NULL DEFAULT '';

-- Se rehace para que la especialidad entre en la clave. Vacía: vale para todas.
CREATE TABLE politica_plazos_nueva (
    politica_id INTEGER NOT NULL REFERENCES politicas_atencion(id) ON DELETE CASCADE,
    especialidad TEXT NOT NULL DEFAULT '',
    prioridad INTEGER NOT NULL CHECK (prioridad BETWEEN 1 AND 4),
    hito TEXT NOT NULL CHECK (hito IN ('revisar', 'empezar', 'resolver')),
    minutos INTEGER NOT NULL CHECK (minutos > 0),
    laboral INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (politica_id, especialidad, prioridad, hito)
);
INSERT INTO politica_plazos_nueva (politica_id, prioridad, hito, minutos, laboral)
SELECT politica_id, prioridad, hito, minutos, laboral FROM politica_plazos;
DROP TABLE politica_plazos;
ALTER TABLE politica_plazos_nueva RENAME TO politica_plazos;
CREATE INDEX politica_plazos_especialidad ON politica_plazos (especialidad);

-- 1: mientras dura esta espera no corre el plazo de resolver. Se decide al pararla.
ALTER TABLE orden_esperas ADD COLUMN pausa INTEGER NOT NULL DEFAULT 0;
-- Cuándo vencía sin contar las esperas. Vacío: no ha habido ninguna que lo pare.
ALTER TABLE orden_plazos ADD COLUMN sin_pausas TEXT;
