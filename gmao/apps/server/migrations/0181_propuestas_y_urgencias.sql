-- Las órdenes del preventivo pueden esperar a que alguien las acepte, y una urgencia que no podía esperar se apunta
-- después de atenderla y la revisa otra persona.

-- Cómo salen las órdenes de un plan: 'automatica', 'propuesta' o vacío, lo que diga la organización.
ALTER TABLE planes ADD COLUMN emision TEXT CHECK (emision IN ('automatica', 'propuesta'));

-- Las organizaciones que ya usan el programa siguen como estaban: se mandan solas y sin límite. Las nuevas empiezan
-- proponiendo.
INSERT OR IGNORE INTO organizacion_ajustes (organizacion_id, clave, valor)
SELECT id, 'preventivo_solo', '1' FROM organizaciones WHERE padre_id IS NULL;
INSERT OR IGNORE INTO organizacion_ajustes (organizacion_id, clave, valor)
SELECT id, 'preventivo_tope', '0' FROM organizaciones WHERE padre_id IS NULL;

CREATE TABLE orden_propuestas (
    orden_id INTEGER PRIMARY KEY REFERENCES ordenes(id) ON DELETE CASCADE,
    -- Por qué no se mandó sola: lo pide el plan, la organización, o ya se habían mandado muchas ese día.
    por TEXT NOT NULL CHECK (por IN ('plan', 'organizacion', 'tope')),
    resultado TEXT NOT NULL DEFAULT '' CHECK (resultado IN ('', 'aceptada', 'rechazada')),
    -- Si se rechaza, hasta cuándo no se vuelve a proponer, y a qué día estaba aplazado antes el plan.
    hasta TEXT,
    aplazado_antes TEXT,
    decidida TEXT,
    decidida_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE INDEX orden_propuestas_decidida_por ON orden_propuestas (decidida_por);

CREATE TABLE orden_urgencias (
    orden_id INTEGER PRIMARY KEY REFERENCES ordenes(id) ON DELETE CASCADE,
    -- Por qué no podía esperar y qué se hizo para que no hubiera peligro.
    motivo TEXT NOT NULL,
    medidas TEXT NOT NULL,
    -- ¿Se trabajó con la seguridad que pide la máquina? Si no, por qué.
    segura INTEGER NOT NULL CHECK (segura IN (0, 1)),
    sin_seguridad TEXT NOT NULL DEFAULT '',
    -- Lo que no tenía en regla quien la atendió, el día que la atendió.
    le_faltaba TEXT NOT NULL DEFAULT '',
    -- Cuándo fue de verdad y cuándo se apuntó.
    empezo TEXT NOT NULL,
    acabo TEXT,
    registrada TEXT NOT NULL DEFAULT (datetime('now')),
    registrada_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    resultado TEXT NOT NULL DEFAULT '' CHECK (resultado IN ('', 'bien', 'mejorar', 'podia_esperar')),
    comentario TEXT NOT NULL DEFAULT '',
    revisada TEXT,
    revisada_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE INDEX orden_urgencias_registrada_por ON orden_urgencias (registrada_por);
CREATE INDEX orden_urgencias_revisada_por ON orden_urgencias (revisada_por);
