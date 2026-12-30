-- Integraciones de cada organización y los eventos que reciben. Ver docs/ingenieria/adr/0046-integraciones.md.
-- Una integración une un conector del catálogo (en el código) con una cuenta técnica de la organización, que es con la
-- que entra. Su configuración no guarda secretos: la credencial es la de la cuenta técnica (solo su resumen).
CREATE TABLE integraciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    conector TEXT NOT NULL,
    version INTEGER NOT NULL,
    nombre TEXT NOT NULL,
    cuenta_id INTEGER NOT NULL REFERENCES usuarios(id),
    configuracion TEXT NOT NULL DEFAULT '{}',
    estado TEXT NOT NULL DEFAULT 'activa' CHECK (estado IN ('activa', 'pausada', 'revocada')),
    estado_desde TEXT NOT NULL DEFAULT (datetime('now')),
    creada TEXT NOT NULL DEFAULT (datetime('now')),
    creada_por INTEGER REFERENCES usuarios(id)
);
-- Una cuenta técnica sirve a una sola integración viva.
CREATE UNIQUE INDEX integraciones_cuenta ON integraciones (cuenta_id) WHERE estado <> 'revocada';
CREATE INDEX integraciones_organizacion ON integraciones (organizacion_id, estado);

-- Cada evento recibido, con la clave que le pone el sistema de fuera: la misma clave es el mismo evento, así que
-- repetirlo no repite su efecto. `intentos` cuenta las veces que ha llegado. `datos` solo guarda los campos que el
-- conector admite. estado: pendiente (en curso o sin saber cómo acabó), hecho, sin_efecto (se apuntó sin hacer nada) o
-- error (se puede volver a enviar).
CREATE TABLE integracion_eventos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    integracion_id INTEGER NOT NULL REFERENCES integraciones(id),
    clave TEXT NOT NULL,
    tipo TEXT NOT NULL,
    datos TEXT NOT NULL,
    estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'hecho', 'sin_efecto', 'error')),
    intentos INTEGER NOT NULL DEFAULT 1,
    resultado TEXT NOT NULL DEFAULT '',
    error TEXT NOT NULL DEFAULT '',
    correlacion TEXT NOT NULL DEFAULT '',
    recibido TEXT NOT NULL DEFAULT (datetime('now')),
    ultimo_intento TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (integracion_id, clave)
);
CREATE INDEX integracion_eventos_estado ON integracion_eventos (integracion_id, estado, recibido);
