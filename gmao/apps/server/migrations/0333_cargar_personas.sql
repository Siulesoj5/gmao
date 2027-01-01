-- Las personas también se cargan desde una hoja: el tipo de carga admite 'personas'.
-- Ver docs/ingenieria/adr/0179-personas-desde-una-hoja.md.
-- SQLite no deja cambiar un CHECK. En vez de rehacer las tablas, a las que apuntan otras, se pone una columna nueva con
-- los mismos valores y se le da el nombre de la vieja.
DROP INDEX correspondencias_nombre;
ALTER TABLE correspondencias_importacion
ADD COLUMN tipo_nuevo TEXT NOT NULL DEFAULT 'activos' CHECK (tipo_nuevo IN ('activos', 'repuestos', 'planes', 'personas'));
UPDATE correspondencias_importacion SET tipo_nuevo = tipo;
ALTER TABLE correspondencias_importacion DROP COLUMN tipo;
ALTER TABLE correspondencias_importacion RENAME COLUMN tipo_nuevo TO tipo;
CREATE UNIQUE INDEX correspondencias_nombre ON correspondencias_importacion (organizacion_id, tipo, nombre)
WHERE retirada IS NULL;

ALTER TABLE importaciones
ADD COLUMN tipo_nuevo TEXT NOT NULL DEFAULT 'activos' CHECK (tipo_nuevo IN ('activos', 'repuestos', 'planes', 'personas'));
UPDATE importaciones SET tipo_nuevo = tipo;
ALTER TABLE importaciones DROP COLUMN tipo;
ALTER TABLE importaciones RENAME COLUMN tipo_nuevo TO tipo;
