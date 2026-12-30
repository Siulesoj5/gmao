-- Los planes de un modelo son la plantilla de los de sus máquinas: llevan los mismos datos, un número que sube cada vez
-- que cambian, y cada plan recuerda de cuál salió y con qué número.
ALTER TABLE modelo_planes ADD COLUMN cada_horas REAL;
ALTER TABLE modelo_planes ADD COLUMN fija INTEGER NOT NULL DEFAULT 0;
ALTER TABLE modelo_planes ADD COLUMN antelacion_dias INTEGER NOT NULL DEFAULT 0;
ALTER TABLE modelo_planes ADD COLUMN margen_dias INTEGER NOT NULL DEFAULT 0;
ALTER TABLE modelo_planes ADD COLUMN origen TEXT NOT NULL DEFAULT '';
ALTER TABLE modelo_planes ADD COLUMN evita TEXT NOT NULL DEFAULT '';
ALTER TABLE modelo_planes ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;

ALTER TABLE planes ADD COLUMN plantilla_id INTEGER REFERENCES modelo_planes(id) ON DELETE SET NULL;
ALTER TABLE planes ADD COLUMN plantilla_revision INTEGER;
CREATE INDEX planes_plantilla ON planes (plantilla_id);
