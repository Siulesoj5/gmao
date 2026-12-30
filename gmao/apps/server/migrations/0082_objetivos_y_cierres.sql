-- Objetivos de cada organización y meses cerrados. Ver docs/ingenieria/adr/0055-indicadores.md.
-- `indicador` es el código del catálogo (features/indicadores/domain/catalogo.ts).
CREATE TABLE indicador_objetivos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    indicador TEXT NOT NULL,
    -- NULL: desde ese día no hay objetivo.
    meta REAL,
    -- A partir de aquí ya no es un aviso, es que va mal.
    limite REAL,
    desde TEXT NOT NULL,
    motivo TEXT NOT NULL,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    CHECK (meta IS NOT NULL OR limite IS NULL)
);
CREATE INDEX indicador_objetivos_org ON indicador_objetivos (organizacion_id, indicador, desde);
CREATE INDEX indicador_objetivos_usuario ON indicador_objetivos (usuario_id);

-- Los que hasta ahora venían puestos en el programa para todos.
INSERT INTO indicador_objetivos (organizacion_id, indicador, meta, desde, motivo)
SELECT o.id, x.indicador, x.meta, '2000-01-01', 'El que traía el programa'
FROM organizaciones o
JOIN (SELECT 'disponibilidad' AS indicador, 97 AS meta UNION ALL SELECT 'preventivo', 65 UNION ALL SELECT 'mttr', 4) x;

-- Lo que valía cada indicador al cerrar el mes. No se cambia: si se corrige algo, se añade otra revisión.
CREATE TABLE indicador_cierres (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    mes TEXT NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1,
    indicador TEXT NOT NULL,
    -- Con qué versión de la fórmula se calculó.
    version INTEGER NOT NULL,
    valor REAL,
    estado TEXT NOT NULL CHECK (estado IN ('valido', 'parcial', 'no_evaluable')),
    -- De qué cifras sale, en JSON: [{ "nombre", "valor" }].
    componentes TEXT NOT NULL DEFAULT '[]',
    meta REAL,
    motivo TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (organizacion_id, mes, revision, indicador)
);
CREATE INDEX indicador_cierres_usuario ON indicador_cierres (usuario_id);
