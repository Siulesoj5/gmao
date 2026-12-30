-- Lo que informa el programa de copias (npm run copia) cada vez que hace, comprueba o restaura una copia, para avisar
-- si una falla o si hace demasiado que no se hace ninguna. Ver docs/ingenieria/adr/0061-aviso-de-copias-y-entorno.md.
-- No guarda la copia ni su clave: solo qué pasó.
CREATE TABLE copias_registro (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    operacion TEXT NOT NULL CHECK (operacion IN ('crear', 'comprobar', 'restaurar')),
    resultado TEXT NOT NULL CHECK (resultado IN ('bien', 'mal')),
    copia TEXT NOT NULL DEFAULT '',
    origen TEXT NOT NULL DEFAULT '',
    entorno TEXT NOT NULL CHECK (entorno IN ('produccion', 'prueba')),
    bytes INTEGER,
    segundos REAL,
    detalle TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL,
    cuenta_id INTEGER REFERENCES usuarios (id)
);
CREATE INDEX copias_registro_creado ON copias_registro (operacion, creado);
