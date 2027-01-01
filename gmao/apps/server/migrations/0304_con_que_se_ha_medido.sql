-- Con qué aparato se ha hecho cada medida de una orden, y cuáles quedan en duda si el aparato medía mal.
ALTER TABLE gama_tareas ADD COLUMN exige_aparato INTEGER NOT NULL DEFAULT 0 CHECK (exige_aparato IN (0, 1));
ALTER TABLE orden_tareas ADD COLUMN exige_aparato INTEGER NOT NULL DEFAULT 0 CHECK (exige_aparato IN (0, 1));
ALTER TABLE orden_tareas ADD COLUMN instrumento_id INTEGER REFERENCES instrumentos(id) ON DELETE SET NULL;
CREATE INDEX orden_tareas_instrumento ON orden_tareas (instrumento_id);

-- Una medida en duda puede ser de un punto de medida, del checklist de una orden o de un control de calidad.
CREATE TABLE instrumento_impactos_nueva (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actuacion_id INTEGER NOT NULL REFERENCES instrumento_actuaciones(id) ON DELETE CASCADE,
    lectura_id INTEGER REFERENCES lecturas(id) ON DELETE CASCADE,
    tarea_id INTEGER REFERENCES orden_tareas(id) ON DELETE CASCADE,
    medida_id INTEGER REFERENCES control_medidas(id) ON DELETE CASCADE,
    -- NULL: sin mirar todavía.
    evaluacion TEXT CHECK (evaluacion IN ('vale', 'repetir', 'no_vale')),
    nota TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    evaluada TEXT,
    -- Cuándo se volvió a medir: desde entonces la duda no es de lo que hay apuntado.
    repetida TEXT,
    CHECK ((lectura_id IS NOT NULL) + (tarea_id IS NOT NULL) + (medida_id IS NOT NULL) = 1),
    UNIQUE (actuacion_id, lectura_id),
    UNIQUE (actuacion_id, tarea_id),
    UNIQUE (actuacion_id, medida_id)
);
INSERT INTO instrumento_impactos_nueva (id, actuacion_id, lectura_id, evaluacion, nota, usuario_id, evaluada)
SELECT id, actuacion_id, lectura_id, evaluacion, nota, usuario_id, evaluada FROM instrumento_impactos;
DROP TABLE instrumento_impactos;
ALTER TABLE instrumento_impactos_nueva RENAME TO instrumento_impactos;
CREATE INDEX instrumento_impactos_lectura ON instrumento_impactos (lectura_id);
CREATE INDEX instrumento_impactos_tarea ON instrumento_impactos (tarea_id);
CREATE INDEX instrumento_impactos_medida ON instrumento_impactos (medida_id);
CREATE INDEX instrumento_impactos_usuario ON instrumento_impactos (usuario_id);
