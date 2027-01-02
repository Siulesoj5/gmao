-- Pasos que piden un archivo, una firma o una tabla que se rellena.
-- firma_otro: no firma quien hace el trabajo.
-- tabla: {"columnas": [{"id": 1, "texto": "Temperatura", "tipo": "numero", "unidad": "°C", "minimo": null, "maximo": 80}],
-- "puntos": [{"id": 1, "texto": "Rodamiento 1"}]}. Sin puntos, las filas las pone quien la rellena.
ALTER TABLE gama_tareas ADD COLUMN firma_otro INTEGER NOT NULL DEFAULT 0 CHECK (firma_otro IN (0, 1));
ALTER TABLE gama_tareas ADD COLUMN tabla TEXT NOT NULL DEFAULT '';
ALTER TABLE orden_tareas ADD COLUMN firma_otro INTEGER NOT NULL DEFAULT 0 CHECK (firma_otro IN (0, 1));
ALTER TABLE orden_tareas ADD COLUMN tabla TEXT NOT NULL DEFAULT '';
-- Para saber qué unidades se usan sin leer los pasos que no tienen tabla.
CREATE INDEX gama_tareas_tabla ON gama_tareas (tabla);

-- Lo escrito en cada casilla. `fila` y `columna` son los números que les da la gama, que no cambian al moverlas ni al
-- cambiarles el nombre: así se sigue el mismo punto de una orden a otra.
CREATE TABLE orden_tarea_casillas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tarea_id INTEGER NOT NULL REFERENCES orden_tareas(id) ON DELETE CASCADE,
    fila INTEGER NOT NULL,
    punto TEXT NOT NULL,
    columna INTEGER NOT NULL,
    nombre TEXT NOT NULL,
    unidad TEXT NOT NULL DEFAULT '',
    minimo REAL,
    maximo REAL,
    valor REAL,
    texto TEXT NOT NULL DEFAULT '',
    mal INTEGER NOT NULL DEFAULT 0 CHECK (mal IN (0, 1)),
    UNIQUE (tarea_id, fila, columna)
);
