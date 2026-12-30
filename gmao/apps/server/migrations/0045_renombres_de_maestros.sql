-- Propuestas de cambio de nombre de un código de una tabla maestra. El código no cambia nunca (lo guardan las órdenes
-- y las averías); el nombre sí, pero si el código ya se usa y la instalación pide validar los maestros, el cambio se
-- propone y lo acepta otra persona que pueda cambiar el código. También sirve para que quien administra una
-- organización proponga un nombre mejor para un código del catálogo común.
-- estado: pendiente | aceptado | rechazado | retirado. Solo puede haber una pendiente por código.
CREATE TABLE maestro_renombres (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lista TEXT NOT NULL,
    codigo TEXT NOT NULL,
    nombre_antes TEXT NOT NULL,
    nombre_nuevo TEXT NOT NULL,
    motivo TEXT NOT NULL DEFAULT '',
    estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aceptado', 'rechazado', 'retirado')),
    propuesto_por INTEGER REFERENCES usuarios(id),
    propuesto TEXT NOT NULL DEFAULT (datetime('now')),
    resuelto_por INTEGER REFERENCES usuarios(id),
    resuelto TEXT,
    motivo_resolucion TEXT NOT NULL DEFAULT ''
);
CREATE UNIQUE INDEX maestro_renombres_uno_pendiente ON maestro_renombres (lista, codigo) WHERE estado = 'pendiente';
