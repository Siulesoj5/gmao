-- Peticiones repetidas: lo que se guarda para que reintentar una escritura no la haga dos veces.
-- Ver docs/ingenieria/adr/0021-peticiones-repetidas.md.

-- `huella` es el resumen de lo pedido: la misma clave con otra petición es un error.
-- `estado` es null mientras no se sabe cómo acabó. Las filas se borran pasado un día.
CREATE TABLE claves_peticion (
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    clave TEXT NOT NULL,
    huella TEXT NOT NULL,
    estado INTEGER,
    respuesta TEXT,
    creada TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (usuario_id, clave)
) WITHOUT ROWID;
CREATE INDEX claves_peticion_creada ON claves_peticion (creada);
