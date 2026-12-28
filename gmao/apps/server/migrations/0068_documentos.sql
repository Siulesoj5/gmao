-- Documentos con revisiones, aprobación y vigencia. Ver docs/ingenieria/adr/0029-documentos-con-revisiones.md.

-- La ficha: lo que no cambia de una revisión a otra. `general`: vale para toda la organización.
-- `critico`: quien prepara una revisión no puede aprobarla.
CREATE TABLE documentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    codigo TEXT NOT NULL,
    titulo TEXT NOT NULL,
    tipo TEXT NOT NULL,
    procedencia TEXT NOT NULL,
    idioma TEXT NOT NULL DEFAULT 'es',
    fabricante TEXT NOT NULL DEFAULT '',
    referencia TEXT NOT NULL DEFAULT '',
    palabras TEXT NOT NULL DEFAULT '',
    general INTEGER NOT NULL DEFAULT 0,
    critico INTEGER NOT NULL DEFAULT 0,
    responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    retirado TEXT,
    retirado_motivo TEXT NOT NULL DEFAULT '',
    version INTEGER NOT NULL DEFAULT 1,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (organizacion_id, codigo)
);

-- Para qué máquinas o clases de máquina vale. Cada fila lleva una cosa o la otra.
CREATE TABLE documento_ambitos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    documento_id INTEGER NOT NULL REFERENCES documentos(id) ON DELETE CASCADE,
    activo_id INTEGER REFERENCES activos(id) ON DELETE CASCADE,
    clase_id INTEGER REFERENCES tax_clases(id) ON DELETE CASCADE,
    CHECK ((activo_id IS NULL) <> (clase_id IS NULL)),
    UNIQUE (documento_id, activo_id),
    UNIQUE (documento_id, clase_id)
);
CREATE INDEX documento_ambitos_activo ON documento_ambitos (activo_id);
CREATE INDEX documento_ambitos_clase ON documento_ambitos (clase_id);

-- `vigor_hasta` es el primer día en que ya no vale. Sus archivos están en `adjuntos`, con entidad 'revision'.
-- `manifiesto`: el nombre y la huella de cada archivo el día en que se aprobó.
CREATE TABLE documento_revisiones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    documento_id INTEGER NOT NULL REFERENCES documentos(id) ON DELETE CASCADE,
    numero INTEGER NOT NULL,
    estado TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'en_revision', 'publicada')),
    cambios TEXT NOT NULL,
    contenido TEXT NOT NULL DEFAULT '',
    enlace TEXT NOT NULL DEFAULT '',
    emision TEXT,
    vigor_desde TEXT,
    vigor_hasta TEXT,
    revisar TEXT,
    caduca TEXT,
    autor_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    enviada TEXT,
    enviada_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    publicada TEXT,
    aprobada_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    manifiesto TEXT NOT NULL DEFAULT '[]',
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (documento_id, numero)
);
-- Solo una revisión a medias por documento, y solo una publicada sin fecha de fin.
CREATE UNIQUE INDEX documento_revisiones_abierta ON documento_revisiones (documento_id) WHERE estado <> 'publicada';
CREATE UNIQUE INDEX documento_revisiones_ultima ON documento_revisiones (documento_id)
    WHERE estado = 'publicada' AND vigor_hasta IS NULL;

CREATE TABLE documento_eventos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    documento_id INTEGER NOT NULL REFERENCES documentos(id) ON DELETE CASCADE,
    numero INTEGER,
    tipo TEXT NOT NULL,
    motivo TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX documento_eventos_documento ON documento_eventos (documento_id, id);
