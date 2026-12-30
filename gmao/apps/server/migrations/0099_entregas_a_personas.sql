-- Herramientas, equipos de protección (EPI) y aparatos de medida que se dan a cada persona.
-- Ver docs/ingenieria/adr/0085-entregas-a-personas.md.

-- De un EPI: cuál es de la lista de EPI, su talla y cada cuántos meses se cambia. El artículo es de una talla.
ALTER TABLE repuestos ADD COLUMN epi TEXT REFERENCES epis(codigo);
ALTER TABLE repuestos ADD COLUMN talla TEXT NOT NULL DEFAULT '';
ALTER TABLE repuestos ADD COLUMN vida_meses INTEGER;
CREATE INDEX repuestos_epi ON repuestos (epi);

CREATE TABLE material_entregas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    persona_id INTEGER NOT NULL REFERENCES usuarios(id),
    -- Un artículo del almacén o un aparato de medida.
    repuesto_id INTEGER REFERENCES repuestos(id),
    instrumento_id INTEGER REFERENCES instrumentos(id),
    lote_id INTEGER REFERENCES lotes(id),
    -- suyo: lo tiene hasta que lo devuelve o se cambia. prestamo: con fecha de vuelta. gasto: no vuelve.
    modo TEXT NOT NULL CHECK (modo IN ('suyo', 'prestamo', 'gasto')),
    cantidad REAL NOT NULL CHECK (cantidad > 0),
    -- Lo que sigue teniendo.
    quedan REAL NOT NULL CHECK (quedan >= 0 AND quedan <= cantidad),
    fecha TEXT NOT NULL,
    vuelve TEXT,
    -- Hasta cuándo vale (EPI).
    cambiar TEXT,
    estado TEXT NOT NULL DEFAULT '',
    entregado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    -- Lo que contesta quien lo recibe, y la última vez que se comprobó que lo tiene.
    respuesta TEXT CHECK (respuesta IN ('recibido', 'no_conforme')),
    respuesta_nota TEXT NOT NULL DEFAULT '',
    respondido TEXT,
    comprobado TEXT,
    -- La salida del almacén, y la entrega de la que viene si se lo ha pasado otra persona.
    movimiento_id INTEGER REFERENCES movimientos(id) ON DELETE SET NULL,
    origen_id INTEGER REFERENCES material_entregas(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    CHECK ((repuesto_id IS NULL) <> (instrumento_id IS NULL))
);
CREATE INDEX material_entregas_org ON material_entregas (organizacion_id, quedan);
CREATE INDEX material_entregas_persona ON material_entregas (persona_id);
CREATE INDEX material_entregas_repuesto ON material_entregas (repuesto_id);
CREATE INDEX material_entregas_instrumento ON material_entregas (instrumento_id);
CREATE INDEX material_entregas_lote ON material_entregas (lote_id);
CREATE INDEX material_entregas_entregado_por ON material_entregas (entregado_por);
CREATE INDEX material_entregas_movimiento ON material_entregas (movimiento_id);
CREATE INDEX material_entregas_origen ON material_entregas (origen_id);

-- Lo que le pasa después. No se cambia ni se borra.
CREATE TABLE material_sucesos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entrega_id INTEGER NOT NULL REFERENCES material_entregas(id) ON DELETE CASCADE,
    que TEXT NOT NULL CHECK (que IN ('devuelve', 'danado', 'perdido', 'desechado', 'pasa', 'amplia', 'comprueba')),
    cantidad REAL NOT NULL,
    nota TEXT NOT NULL DEFAULT '',
    movimiento_id INTEGER REFERENCES movimientos(id) ON DELETE SET NULL,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX material_sucesos_entrega ON material_sucesos (entrega_id);
CREATE INDEX material_sucesos_movimiento ON material_sucesos (movimiento_id);
CREATE INDEX material_sucesos_usuario ON material_sucesos (usuario_id);

-- Lo que tiene que tener quien hace un trabajo.
CREATE TABLE dotaciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    nombre TEXT NOT NULL,
    -- De dónde sale: la evaluación de riesgos, un procedimiento…
    motivo TEXT NOT NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX dotaciones_org ON dotaciones (organizacion_id);

CREATE TABLE dotacion_lineas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    dotacion_id INTEGER NOT NULL REFERENCES dotaciones(id) ON DELETE CASCADE,
    -- Un EPI de la lista, de la talla que sea, o un artículo concreto.
    epi TEXT REFERENCES epis(codigo),
    repuesto_id INTEGER REFERENCES repuestos(id),
    cantidad REAL NOT NULL CHECK (cantidad > 0),
    CHECK ((epi IS NULL) <> (repuesto_id IS NULL))
);
CREATE INDEX dotacion_lineas_dotacion ON dotacion_lineas (dotacion_id);
CREATE INDEX dotacion_lineas_epi ON dotacion_lineas (epi);
CREATE INDEX dotacion_lineas_repuesto ON dotacion_lineas (repuesto_id);

CREATE TABLE dotacion_personas (
    dotacion_id INTEGER NOT NULL REFERENCES dotaciones(id) ON DELETE CASCADE,
    persona_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    PRIMARY KEY (dotacion_id, persona_id)
);
CREATE INDEX dotacion_personas_persona ON dotacion_personas (persona_id);
