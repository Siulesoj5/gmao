-- Títulos, carnés y autorizaciones: de dónde salen, desde cuándo valen, quién los ha comprobado y si están retirados.
-- Ver docs/ingenieria/adr/0093-papeles-de-las-personas.md.
CREATE TABLE usuario_habilitaciones_nueva (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    tipo TEXT NOT NULL REFERENCES tipos_habilitacion(codigo),
    -- Un título, lo que pide una norma, lo que autoriza la empresa u otra cosa. NULL: de antes de apuntarlo.
    clase TEXT CHECK (clase IN ('titulo', 'norma', 'empresa', 'otra')),
    numero TEXT NOT NULL DEFAULT '',
    emisor TEXT NOT NULL DEFAULT '',
    -- Para qué trabajos, instalaciones o tensiones vale.
    alcance TEXT NOT NULL DEFAULT '',
    emitida TEXT,
    desde TEXT,
    caduca TEXT CHECK (caduca >= desde),
    -- Solo cuenta 'valida'. Al renovar se guarda otra fila: la de antes sigue valiendo hasta que se comprueba la nueva.
    estado TEXT NOT NULL DEFAULT 'valida' CHECK (estado IN ('pendiente', 'valida', 'suspendida', 'retirada')),
    -- Lo que se vio al comprobarla o por qué se suspendió o se retiró.
    nota TEXT NOT NULL DEFAULT '',
    decidida TEXT,
    decidida_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Lo que ya estaba apuntado sigue valiendo.
INSERT INTO usuario_habilitaciones_nueva (usuario_id, tipo, caduca)
SELECT usuario_id, tipo, caduca FROM usuario_habilitaciones;
DROP TABLE usuario_habilitaciones;
ALTER TABLE usuario_habilitaciones_nueva RENAME TO usuario_habilitaciones;
CREATE INDEX usuario_habilitaciones_usuario ON usuario_habilitaciones (usuario_id, tipo);
CREATE INDEX usuario_habilitaciones_tipo ON usuario_habilitaciones (tipo);
CREATE INDEX usuario_habilitaciones_decidida_por ON usuario_habilitaciones (decidida_por);
CREATE INDEX usuario_habilitaciones_creado_por ON usuario_habilitaciones (creado_por);
