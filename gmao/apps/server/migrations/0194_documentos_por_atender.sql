-- Lo que hay que atender de los documentos. Ver docs/ingenieria/adr/0132-documentos-por-atender.md.
-- Cuándo miró alguien por última vez si el enlace al original funciona. El programa no lo abre solo.
ALTER TABLE documento_revisiones ADD COLUMN enlace_mirado TEXT;
ALTER TABLE documento_revisiones ADD COLUMN enlace_funciona INTEGER;
ALTER TABLE documento_revisiones ADD COLUMN enlace_mirado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL;
CREATE INDEX documento_revisiones_enlace_mirado_por ON documento_revisiones (enlace_mirado_por);

-- Un documento que no puede faltar solo en las máquinas que tienen un plan de mantenimiento en marcha.
ALTER TABLE documento_exigencias ADD COLUMN solo_con_plan INTEGER NOT NULL DEFAULT 0;
DROP INDEX documento_exigencias_una;
CREATE UNIQUE INDEX documento_exigencias_una
    ON documento_exigencias (organizacion_id, tipo, COALESCE(clase_id, 0), solo_criticas, solo_con_plan);
