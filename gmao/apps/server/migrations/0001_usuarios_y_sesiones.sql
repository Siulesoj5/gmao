-- Personas, sesiones e intentos fallidos al entrar.
-- Las migraciones nunca se cambian una vez publicadas: se añade otra.

-- rol: administrador | responsable | tecnico | operador | consulta (ver features/usuarios/domain/roles.ts)
-- especialidad: la del técnico u operador (mecanica, electrica…), o '' si no tiene.
CREATE TABLE usuarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    nombre TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    rol TEXT NOT NULL DEFAULT 'operador',
    especialidad TEXT NOT NULL DEFAULT '',
    activo INTEGER NOT NULL DEFAULT 1,
    debe_cambiar_contrasena INTEGER NOT NULL DEFAULT 0,
    ultima_conexion TEXT,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Solo se guarda el resumen SHA-256 del token de la cookie, nunca el token.
CREATE TABLE sesiones (
    token_hash TEXT PRIMARY KEY,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    caduca TEXT NOT NULL
);

-- clave: resumen del email o de la conexión, para limitar los intentos.
CREATE TABLE intentos_fallidos (
    clave TEXT NOT NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX intentos_fallidos_clave ON intentos_fallidos (clave, creado);

-- Ajustes generales (clave y valor): por ejemplo, el enlace al código fuente.
CREATE TABLE ajustes (
    clave TEXT PRIMARY KEY,
    valor TEXT NOT NULL
);
