-- Transferencias de datos de una organización real a su entorno de prueba, para ampliarlo con lo que se ha dado de alta
-- después de crearlo. Ver docs/ingenieria/adr/0049-transferencias-a-entornos-de-prueba.md.
-- Se simulan (manifiesto de lo que se copiaría), las aprueba otra persona que administre el origen, se concilian y se
-- pueden deshacer mientras no se haya trabajado con lo copiado.
CREATE TABLE transferencias (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    origen_id INTEGER NOT NULL REFERENCES organizaciones (id),
    destino_id INTEGER NOT NULL REFERENCES organizaciones (id),
    estado TEXT NOT NULL CHECK (estado IN ('propuesta', 'hecha', 'rechazada', 'deshecha')),
    motivo TEXT NOT NULL,
    -- Lo que se copiaría, contado al simular: {"ubicaciones": 2, "activos": 3, ...}.
    manifiesto TEXT NOT NULL,
    -- Lo copiado y la conciliación, al hacerla.
    resultado TEXT,
    propuesta TEXT NOT NULL,
    propuesta_por INTEGER REFERENCES usuarios (id),
    resuelta TEXT,
    resuelta_por INTEGER REFERENCES usuarios (id),
    deshecha TEXT,
    deshecha_por INTEGER REFERENCES usuarios (id),
    motivo_cierre TEXT
);
CREATE INDEX transferencias_origen ON transferencias (origen_id, id);

-- De qué transferencia sale cada copia: así se concilia y se puede deshacer solo lo suyo.
ALTER TABLE ubicaciones ADD COLUMN transferencia_id INTEGER REFERENCES transferencias (id);
ALTER TABLE activos ADD COLUMN transferencia_id INTEGER REFERENCES transferencias (id);
ALTER TABLE almacenes ADD COLUMN transferencia_id INTEGER REFERENCES transferencias (id);
