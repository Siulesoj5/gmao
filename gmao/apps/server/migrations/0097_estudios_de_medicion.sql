-- Si uno se puede fiar de lo que mide un aparato en el trabajo de cada día.
-- Ver docs/ingenieria/adr/0083-fiarse-de-las-medidas.md.
CREATE TABLE msa_estudios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    instrumento_id INTEGER NOT NULL REFERENCES instrumentos(id) ON DELETE CASCADE,
    -- repetir: varias personas miden varias piezas varias veces. sesgo: algo que se sabe cuánto mide.
    -- estabilidad: lo mismo, cada cierto tiempo.
    tipo TEXT NOT NULL CHECK (tipo IN ('repetir', 'sesgo', 'estabilidad')),
    titulo TEXT NOT NULL,
    fecha TEXT NOT NULL,
    -- Nombres o letras de quien mide, en una lista. Solo en «repetir».
    personas TEXT NOT NULL DEFAULT '[]',
    piezas INTEGER NOT NULL DEFAULT 1 CHECK (piezas BETWEEN 1 AND 60),
    repeticiones INTEGER NOT NULL CHECK (repeticiones BETWEEN 1 AND 50),
    referencia REAL,
    tolerancia REAL CHECK (tolerancia > 0),
    -- Cómo se ha hecho y lo que se da por supuesto.
    diseno TEXT NOT NULL,
    supuestos TEXT NOT NULL DEFAULT '',
    estado TEXT NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'cerrado', 'anulado')),
    decision TEXT CHECK (decision IN ('sirve', 'con_limites', 'no_sirve')),
    conclusion TEXT NOT NULL DEFAULT '',
    cerrado TEXT,
    cerrado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX msa_estudios_instrumento ON msa_estudios (instrumento_id);
CREATE INDEX msa_estudios_cerrado_por ON msa_estudios (cerrado_por);
CREATE INDEX msa_estudios_creado_por ON msa_estudios (creado_por);

CREATE TABLE msa_medidas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    estudio_id INTEGER NOT NULL REFERENCES msa_estudios(id) ON DELETE CASCADE,
    -- Los tres empiezan en 0. En «estabilidad», la pieza es la vez que se ha ido a mirar.
    persona INTEGER NOT NULL DEFAULT 0,
    pieza INTEGER NOT NULL DEFAULT 0,
    repeticion INTEGER NOT NULL,
    valor REAL NOT NULL,
    -- Qué día se fue a mirar. Solo en «estabilidad».
    fecha TEXT,
    UNIQUE (estudio_id, pieza, persona, repeticion)
);
