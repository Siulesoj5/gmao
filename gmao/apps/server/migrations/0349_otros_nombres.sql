-- Otras formas de llamar a lo mismo («cojinete» y «rodamiento»). Solo sirven para encontrarlo: el código y su nombre no cambian.
CREATE TABLE maestro_sinonimos (
    lista TEXT NOT NULL,
    codigo TEXT NOT NULL,
    nombre TEXT NOT NULL,
    -- El nombre sin tildes, mayúsculas ni signos, para no repetirlo.
    normal TEXT NOT NULL,
    creado_por INTEGER REFERENCES usuarios(id),
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (lista, codigo, normal)
) WITHOUT ROWID;
CREATE INDEX maestro_sinonimos_creado_por ON maestro_sinonimos (creado_por);
