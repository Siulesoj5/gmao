-- Segundo factor de las cuentas (códigos de un solo uso, RFC 6238) y sesiones que caducan por inactividad.
-- Ver docs/ingenieria/adr/0020-segundo-factor-y-verificacion-reciente.md.

-- Una fila por persona. `secreto` es el que vale; `secreto_nuevo`, el que se ha preparado y aún no se ha confirmado.
-- `confirmado` es null hasta que se escribe el primer código bueno. `ultimo_paso` impide usar dos veces un código.
CREATE TABLE segundo_factor (
    usuario_id INTEGER PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
    secreto TEXT,
    secreto_nuevo TEXT,
    confirmado TEXT,
    ultimo_paso INTEGER NOT NULL DEFAULT 0
);

-- Códigos para entrar si se pierde el móvil. Solo se guarda su resumen y cada uno vale una vez.
CREATE TABLE codigos_recuperacion (
    codigo_hash TEXT PRIMARY KEY,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    usado TEXT
);
CREATE INDEX codigos_recuperacion_usuario ON codigos_recuperacion (usuario_id);

-- segundo_factor: cuándo se comprobó el segundo factor en esta sesión (null: falta).
-- verificada: cuándo confirmó la persona por última vez que es ella (al entrar o al volver a pedírselo).
-- ultima_actividad: para cerrar la sesión si no se usa.
ALTER TABLE sesiones ADD COLUMN segundo_factor TEXT;
ALTER TABLE sesiones ADD COLUMN verificada TEXT;
ALTER TABLE sesiones ADD COLUMN ultima_actividad TEXT;
CREATE INDEX sesiones_usuario ON sesiones (usuario_id);
