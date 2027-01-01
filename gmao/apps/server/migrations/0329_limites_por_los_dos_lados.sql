-- Un punto de medida puede ser malo por los dos lados (una presión que ni suba ni baje) y puede pedir varias medidas
-- seguidas en alarma antes de crear la orden. Ver docs/ingenieria/adr/0174-medidas-que-faltan-y-confirmar-la-alarma.md.
-- Los límites del lado contrario: por abajo si empeora al subir, por arriba si empeora al bajar.
ALTER TABLE puntos_medida ADD COLUMN alerta_contraria REAL;
ALTER TABLE puntos_medida ADD COLUMN alarma_contraria REAL;
-- Cuántas medidas seguidas en alarma hacen falta para crear la orden.
ALTER TABLE puntos_medida ADD COLUMN muestras INTEGER NOT NULL DEFAULT 1 CHECK (muestras BETWEEN 1 AND 5);
ALTER TABLE punto_limites ADD COLUMN alerta_contraria REAL;
ALTER TABLE punto_limites ADD COLUMN alarma_contraria REAL;
