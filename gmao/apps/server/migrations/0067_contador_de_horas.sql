-- Correcciones y cambios del cuentahoras. Ver docs/ingenieria/adr/0028-contador-de-horas.md.

-- Horas de la máquina = lo que marca su cuentahoras + este desfase. Cambia al ponerle otro o volverlo a cero.
ALTER TABLE activos ADD COLUMN contador_desfase REAL NOT NULL DEFAULT 0;

-- `lectura`: lo que marcaba el cuentahoras, si se apuntó así. `corrige_id`: el apunte que corrige este, que suma o resta la
-- diferencia: el original no se toca.
ALTER TABLE usos ADD COLUMN lectura REAL;
ALTER TABLE usos ADD COLUMN corrige_id INTEGER REFERENCES usos(id) ON DELETE CASCADE;
ALTER TABLE usos ADD COLUMN motivo TEXT NOT NULL DEFAULT '';
CREATE INDEX usos_corrige ON usos (corrige_id) WHERE corrige_id IS NOT NULL;
