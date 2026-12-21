-- Tipos de mantenimiento de la UNE-EN 13306:2018 en las órdenes, trabajos de proveedores y mantenimiento basado en la
-- condición (con el predictivo dentro, como lo define la norma).

-- modalidad, según el tipo de la orden (UNE-EN 13306:2018, apartado 7):
--   correctiva → inmediato (7.8: sin esperar, nada más detectar la avería) | diferido (7.7: se aplaza según unas reglas)
--   preventiva → sistematico (7.3: predeterminado, por calendario o por uso, sin mirar el estado)
--              | condicional (7.4: basado en la condición, porque una medida ha pasado de su límite)
--              | predictivo (7.5: basado en la condición, por la previsión de la tendencia de las medidas)
--   mejora     → ''
ALTER TABLE ordenes ADD COLUMN modalidad TEXT NOT NULL DEFAULT '';
UPDATE ordenes SET modalidad = 'sistematico' WHERE tipo = 'preventiva';
-- Las averías antiguas: las de prioridad urgente o alta se atendieron al momento; el resto, aplazadas.
UPDATE ordenes SET modalidad = CASE WHEN prioridad <= 2 THEN 'inmediato' ELSE 'diferido' END WHERE tipo = 'correctiva';

-- Trabajo hecho por un proveedor (servicio técnico, subcontrata) y lo que costó, en euros.
ALTER TABLE ordenes ADD COLUMN proveedor_id INTEGER REFERENCES proveedores(id);
ALTER TABLE ordenes ADD COLUMN coste_externo REAL;

-- Puntos de medida del mantenimiento basado en la condición (ISO 17359:2018).
-- sentido: 'sube' si el estado empeora cuando el valor sube (vibración, temperatura); 'baja' si empeora cuando baja
--   (aislamiento, presión).
-- valor_alerta / valor_alarma: los límites. Con la alarma se genera una orden condicional.
-- frecuencia_dias: cada cuánto se mide (ruta de inspección).
-- antelacion_dias: si la tendencia llega a la alarma antes de estos días, se genera una orden predictiva.
CREATE TABLE puntos_medida (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    elemento_id INTEGER REFERENCES tax_elementos(id),
    nombre TEXT NOT NULL,
    magnitud TEXT NOT NULL REFERENCES magnitudes(codigo),
    sentido TEXT NOT NULL DEFAULT 'sube',
    valor_alerta REAL,
    valor_alarma REAL NOT NULL,
    frecuencia_dias INTEGER NOT NULL DEFAULT 30,
    antelacion_dias INTEGER NOT NULL DEFAULT 14,
    especialidad TEXT NOT NULL DEFAULT '',
    instrucciones TEXT NOT NULL DEFAULT '',
    activo INTEGER NOT NULL DEFAULT 1,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE lecturas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    punto_id INTEGER NOT NULL REFERENCES puntos_medida(id) ON DELETE CASCADE,
    fecha TEXT NOT NULL,
    valor REAL NOT NULL,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    comentario TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX lecturas_punto ON lecturas (punto_id, fecha);

-- La orden condicional o predictiva sabe de qué punto de medida viene.
ALTER TABLE ordenes ADD COLUMN punto_id INTEGER REFERENCES puntos_medida(id) ON DELETE SET NULL;
