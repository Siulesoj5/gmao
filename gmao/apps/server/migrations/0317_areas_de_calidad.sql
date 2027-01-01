-- Las partes en que la organización divide la calidad: un sitio, un proceso o las dos cosas, y quién responde.
CREATE TABLE calidad_areas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL COLLATE NOCASE,
    ubicacion_id INTEGER REFERENCES ubicaciones(id) ON DELETE SET NULL,
    proceso_id INTEGER REFERENCES sgc_procesos(id) ON DELETE SET NULL,
    responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    desde TEXT NOT NULL,
    hasta TEXT,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (organizacion_id, nombre),
    CHECK (hasta IS NULL OR hasta >= desde)
);
CREATE INDEX calidad_areas_ubicacion ON calidad_areas (ubicacion_id);
CREATE INDEX calidad_areas_proceso ON calidad_areas (proceso_id);
CREATE INDEX calidad_areas_responsable ON calidad_areas (responsable_id);
CREATE INDEX calidad_areas_creado_por ON calidad_areas (creado_por);

ALTER TABLE no_conformidades ADD COLUMN area_id INTEGER REFERENCES calidad_areas(id);
CREATE INDEX no_conformidades_area ON no_conformidades (area_id);
