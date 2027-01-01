-- Los tipos de no conformidad de cada organización: quién las lleva, quién autoriza y en cuántos días según la gravedad.
CREATE TABLE calidad_tipos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    activo INTEGER NOT NULL DEFAULT 1,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX calidad_tipos_organizacion ON calidad_tipos (organizacion_id);

-- Cada cambio es una versión que vale desde un día. Las anteriores no se tocan.
CREATE TABLE calidad_tipo_versiones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tipo_id INTEGER NOT NULL REFERENCES calidad_tipos(id) ON DELETE CASCADE,
    numero INTEGER NOT NULL,
    desde TEXT NOT NULL,
    nombre TEXT NOT NULL,
    cuando TEXT NOT NULL DEFAULT '',
    -- Lo menos grave que puede ser una de este tipo.
    gravedad_minima TEXT CHECK (gravedad_minima IN ('menor', 'mayor', 'critica')),
    responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    -- Quién autoriza aceptarlo así. Vacío: cualquiera que planifique.
    autoriza_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    dias_menor INTEGER,
    dias_mayor INTEGER,
    dias_critica INTEGER,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (tipo_id, numero)
);
CREATE INDEX calidad_tipo_versiones_responsable ON calidad_tipo_versiones (responsable_id);
CREATE INDEX calidad_tipo_versiones_autoriza ON calidad_tipo_versiones (autoriza_id);
CREATE INDEX calidad_tipo_versiones_creado_por ON calidad_tipo_versiones (creado_por);

-- La versión que valía al ponerle el tipo.
ALTER TABLE no_conformidades ADD COLUMN tipo_version_id INTEGER REFERENCES calidad_tipo_versiones(id);
CREATE INDEX no_conformidades_tipo ON no_conformidades (tipo_version_id);
-- De dónde sale la fecha: la pone la casa, un contrato o una ley.
ALTER TABLE no_conformidades ADD COLUMN fecha_clase TEXT NOT NULL DEFAULT 'casa' CHECK (fecha_clase IN ('casa', 'contrato', 'ley'));
