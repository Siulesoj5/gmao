-- Pasos de una gama que preguntan algo más que «bien o mal»: elegir de una lista, escribir o poner una fecha.
-- opciones: [{"texto": "Rota", "mal": 1}]; la que lleva «mal» deja el paso como mal. si_paso y si_es: el paso solo
-- toca si en otro anterior (por su posición) ha salido eso: ok, mal, na o el texto de la opción elegida.
ALTER TABLE gama_tareas ADD COLUMN apartado TEXT NOT NULL DEFAULT '';
ALTER TABLE gama_tareas ADD COLUMN ayuda TEXT NOT NULL DEFAULT '';
ALTER TABLE gama_tareas ADD COLUMN opcional INTEGER NOT NULL DEFAULT 0 CHECK (opcional IN (0, 1));
ALTER TABLE gama_tareas ADD COLUMN exige_foto INTEGER NOT NULL DEFAULT 0 CHECK (exige_foto IN (0, 1));
ALTER TABLE gama_tareas ADD COLUMN opciones TEXT NOT NULL DEFAULT '[]';
ALTER TABLE gama_tareas ADD COLUMN si_paso INTEGER;
ALTER TABLE gama_tareas ADD COLUMN si_es TEXT NOT NULL DEFAULT '';
ALTER TABLE orden_tareas ADD COLUMN apartado TEXT NOT NULL DEFAULT '';
ALTER TABLE orden_tareas ADD COLUMN ayuda TEXT NOT NULL DEFAULT '';
ALTER TABLE orden_tareas ADD COLUMN opcional INTEGER NOT NULL DEFAULT 0 CHECK (opcional IN (0, 1));
ALTER TABLE orden_tareas ADD COLUMN exige_foto INTEGER NOT NULL DEFAULT 0 CHECK (exige_foto IN (0, 1));
ALTER TABLE orden_tareas ADD COLUMN opciones TEXT NOT NULL DEFAULT '[]';
ALTER TABLE orden_tareas ADD COLUMN si_paso INTEGER;
ALTER TABLE orden_tareas ADD COLUMN si_es TEXT NOT NULL DEFAULT '';
ALTER TABLE orden_tareas ADD COLUMN respuesta TEXT NOT NULL DEFAULT '';
-- De qué paso de la orden es la foto.
ALTER TABLE adjuntos ADD COLUMN tarea_id INTEGER REFERENCES orden_tareas(id) ON DELETE SET NULL;
CREATE INDEX adjuntos_tarea ON adjuntos (tarea_id);
