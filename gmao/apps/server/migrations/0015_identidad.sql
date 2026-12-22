-- Identidad: la persona, su relación con cada organización (con su ficha profesional) y su cuenta. Tipologías de
-- usuario, estado de la cuenta, externos temporales, invitaciones, cuentas técnicas, delegaciones y baja controlada.
-- Las migraciones nunca se cambian una vez publicadas: se añade otra.
-- Ver docs/ingenieria/adr/0014-identidad-relaciones-y-cuentas.md.

-- ── Tipologías de usuario ─────────────────────────────────────────────────────────────────────────────────────
-- Una tipología clasifica a la persona (interna, externa…). No da permisos: los permisos salen del rol de cada
-- relación, de los permisos propios, de los alcances y de las delegaciones. Se pueden añadir más desde Tablas maestras.
CREATE TABLE tipologias_usuario (
    codigo TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    activo INTEGER NOT NULL DEFAULT 1
);
INSERT INTO tipologias_usuario (codigo, nombre) VALUES
    ('interno', 'Personal interno'),
    ('externo', 'Personal externo'),
    ('administracion', 'Administración'),
    ('formacion', 'Formación'),
    ('tecnica', 'Cuenta técnica');

-- ── Persona y cuenta ──────────────────────────────────────────────────────────────────────────────────────────
-- La fila de `usuarios` es la persona (identificador interno que no cambia) y su cuenta (email para entrar, que sí
-- puede cambiar, y credenciales). `organizacion_id` y `rol` son los de su relación principal, que también está en
-- `relaciones`.
-- estado_cuenta: activa | suspendida | bloqueada | baja. `activo` vale 1 solo si está activa (se cambian juntos).
-- vigente_hasta: la cuenta deja de valer a partir de este momento (UTC); obligatorio para el personal externo.
-- responsable_id: quien responde de la cuenta (obligatorio para externos y cuentas técnicas).
-- tecnica = 1: cuenta técnica (una integración, por ejemplo); no entra con contraseña, solo con su credencial.
-- finalidad: para qué existe una cuenta técnica. baja: cuándo se dio de baja. preferencias: JSON con las permitidas.
-- La tipología es un código de `tipologias_usuario`. Va sin REFERENCES porque SQLite no deja añadir a una tabla con filas
-- una clave ajena con un valor por defecto: la comprueba el servidor.
ALTER TABLE usuarios ADD COLUMN tipologia TEXT NOT NULL DEFAULT 'interno';
ALTER TABLE usuarios ADD COLUMN estado_cuenta TEXT NOT NULL DEFAULT 'activa';
ALTER TABLE usuarios ADD COLUMN vigente_hasta TEXT;
ALTER TABLE usuarios ADD COLUMN responsable_id INTEGER REFERENCES usuarios(id);
ALTER TABLE usuarios ADD COLUMN tecnica INTEGER NOT NULL DEFAULT 0;
ALTER TABLE usuarios ADD COLUMN finalidad TEXT NOT NULL DEFAULT '';
ALTER TABLE usuarios ADD COLUMN baja TEXT;
ALTER TABLE usuarios ADD COLUMN preferencias TEXT NOT NULL DEFAULT '{}';
UPDATE usuarios SET estado_cuenta = 'suspendida' WHERE activo = 0;

-- ── Relaciones con las organizaciones ─────────────────────────────────────────────────────────────────────────
-- Una por persona y organización. Cada una tiene su rol, su vigencia y su ficha profesional (puesto, teléfono,
-- email de contacto, funciones y notas): cambiar la ficha en una organización no toca la de otra. Dar de baja una
-- relación no borra a la persona ni sus otras relaciones. estado: activa | baja.
CREATE TABLE relaciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    rol TEXT NOT NULL,
    estado TEXT NOT NULL DEFAULT 'activa',
    desde TEXT NOT NULL DEFAULT (datetime('now')),
    hasta TEXT,
    responsable_id INTEGER REFERENCES usuarios(id),
    puesto TEXT NOT NULL DEFAULT '',
    telefono TEXT NOT NULL DEFAULT '',
    email_contacto TEXT NOT NULL DEFAULT '',
    funciones TEXT NOT NULL DEFAULT '',
    notas TEXT NOT NULL DEFAULT '',
    baja TEXT,
    motivo_baja TEXT NOT NULL DEFAULT '',
    UNIQUE (usuario_id, organizacion_id)
);
CREATE INDEX relaciones_organizacion ON relaciones (organizacion_id, estado);
INSERT INTO relaciones (usuario_id, organizacion_id, rol, estado, desde, puesto, telefono, notas)
    SELECT id, organizacion_id, rol, 'activa', creado, puesto, telefono, notas
    FROM usuarios;

-- La relación principal sigue a la persona: al darla de alta se crea, al cambiarle el rol cambia el de la relación,
-- y al pasarla a otra organización se abre la relación nueva y se da de baja la anterior (como hasta ahora).
CREATE TRIGGER usuarios_relacion_alta AFTER INSERT ON usuarios
BEGIN
    INSERT INTO relaciones (usuario_id, organizacion_id, rol, puesto, telefono, notas)
    VALUES (NEW.id, NEW.organizacion_id, NEW.rol, NEW.puesto, NEW.telefono, NEW.notas)
    ON CONFLICT (usuario_id, organizacion_id) DO NOTHING;
END;
CREATE TRIGGER usuarios_relacion_cambio AFTER UPDATE OF organizacion_id, rol ON usuarios
BEGIN
    INSERT INTO relaciones (usuario_id, organizacion_id, rol) VALUES (NEW.id, NEW.organizacion_id, NEW.rol)
    ON CONFLICT (usuario_id, organizacion_id) DO UPDATE SET rol = excluded.rol, estado = 'activa', baja = NULL,
        hasta = NULL;
    UPDATE relaciones SET estado = 'baja', baja = datetime('now'), motivo_baja = 'Cambio de organización principal'
    WHERE usuario_id = NEW.id AND organizacion_id = OLD.organizacion_id AND OLD.organizacion_id <> NEW.organizacion_id;
END;

-- ── Permisos propios por organización ─────────────────────────────────────────────────────────────────────────
-- Un permiso propio (o una prohibición) vale en la organización donde se puso y en las que cuelgan de ella: quien
-- administra una organización no cambia lo que la persona puede hacer en otra. Se rehace la tabla para añadir la
-- organización a la clave; los que había se quedan en la organización principal de cada persona.
CREATE TABLE usuario_permisos_nueva (
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    permiso TEXT NOT NULL,
    concedido INTEGER NOT NULL,
    hasta TEXT,
    motivo TEXT NOT NULL DEFAULT '',
    concedido_por INTEGER REFERENCES usuarios(id),
    PRIMARY KEY (usuario_id, organizacion_id, permiso)
);
INSERT INTO usuario_permisos_nueva (usuario_id, organizacion_id, permiso, concedido, hasta, motivo, concedido_por)
    SELECT p.usuario_id, u.organizacion_id, p.permiso, p.concedido, p.hasta, p.motivo, p.concedido_por
    FROM usuario_permisos p JOIN usuarios u ON u.id = p.usuario_id;
DROP TABLE usuario_permisos;
ALTER TABLE usuario_permisos_nueva RENAME TO usuario_permisos;

-- ── Invitaciones ──────────────────────────────────────────────────────────────────────────────────────────────
-- Solo se guarda el resumen SHA-256 del código de la invitación. Una invitación caducada, revocada o ya usada no
-- activa ninguna cuenta. Si el email ya tiene cuenta, aceptarla (con su contraseña) añade la relación; si no, crea
-- la cuenta. estado: pendiente | aceptada | revocada.
CREATE TABLE invitaciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    email TEXT NOT NULL COLLATE NOCASE,
    rol TEXT NOT NULL,
    tipologia TEXT NOT NULL DEFAULT 'interno' REFERENCES tipologias_usuario(codigo),
    hasta TEXT,
    responsable_id INTEGER REFERENCES usuarios(id),
    codigo_hash TEXT NOT NULL UNIQUE,
    caduca TEXT NOT NULL,
    estado TEXT NOT NULL DEFAULT 'pendiente',
    creada_por INTEGER NOT NULL REFERENCES usuarios(id),
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    usada TEXT,
    usuario_id INTEGER REFERENCES usuarios(id)
);
CREATE INDEX invitaciones_organizacion ON invitaciones (organizacion_id, estado);

-- ── Credenciales de las cuentas técnicas ──────────────────────────────────────────────────────────────────────
-- Solo el resumen SHA-256. Rotar una credencial revoca la anterior de esa cuenta y no toca ninguna otra.
CREATE TABLE credenciales_tecnicas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
    token_hash TEXT NOT NULL UNIQUE,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    revocada TEXT
);
CREATE INDEX credenciales_tecnicas_usuario ON credenciales_tecnicas (usuario_id);

-- ── Delegaciones temporales ───────────────────────────────────────────────────────────────────────────────────
-- Quien otorga cede a otra persona, en una organización y hasta un momento, permisos que él mismo tiene por su rol
-- o por sus permisos propios (no los que le han delegado ni los de administración). Valen mientras el otorgante
-- siga teniéndolos: se comprueba en cada petición.
CREATE TABLE delegaciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    otorgante_id INTEGER NOT NULL REFERENCES usuarios(id),
    beneficiario_id INTEGER NOT NULL REFERENCES usuarios(id),
    permisos TEXT NOT NULL,
    motivo TEXT NOT NULL,
    desde TEXT NOT NULL DEFAULT (datetime('now')),
    hasta TEXT NOT NULL,
    revocada TEXT,
    revocada_por INTEGER REFERENCES usuarios(id),
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX delegaciones_beneficiario ON delegaciones (beneficiario_id, hasta);
CREATE INDEX delegaciones_otorgante ON delegaciones (otorgante_id, hasta);
