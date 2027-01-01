-- Informes de especialistas: vibraciones, termografías, aceites y otras técnicas.
-- Ver docs/ingenieria/adr/0128-informes-de-especialistas.md.
CREATE TABLE diagnosticos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    tecnica TEXT NOT NULL,
    fecha TEXT NOT NULL,
    -- Cómo se midió: el método o la norma, y en qué condiciones estaba la máquina.
    metodo TEXT NOT NULL DEFAULT '',
    carga_pct REAL,
    velocidad_rpm REAL,
    condiciones TEXT NOT NULL DEFAULT '',
    instrumento_id INTEGER REFERENCES instrumentos(id) ON DELETE SET NULL,
    proveedor_id INTEGER REFERENCES proveedores(id) ON DELETE SET NULL,
    especialista TEXT NOT NULL DEFAULT '',
    -- Lo que se ha visto, lo que se cree que pasa y lo que se espera que pase: tres cosas distintas.
    observacion TEXT NOT NULL,
    diagnostico TEXT NOT NULL DEFAULT '',
    pronostico TEXT NOT NULL DEFAULT '',
    horizonte_dias INTEGER,
    confianza TEXT CHECK (confianza IN ('alta', 'media', 'baja')),
    resultado TEXT NOT NULL CHECK (resultado IN ('bien', 'vigilar', 'actuar')),
    recomendacion TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    -- Lo que decide quien planifica. El informe solo propone.
    decision TEXT CHECK (decision IN ('orden', 'nada')),
    orden_id INTEGER REFERENCES ordenes(id) ON DELETE SET NULL,
    decision_motivo TEXT NOT NULL DEFAULT '',
    decidido TEXT,
    decidido_por_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    anulado TEXT,
    anulado_motivo TEXT NOT NULL DEFAULT ''
);
CREATE INDEX diagnosticos_org ON diagnosticos (organizacion_id, fecha);
CREATE INDEX diagnosticos_activo ON diagnosticos (activo_id, tecnica, fecha);
CREATE INDEX diagnosticos_instrumento ON diagnosticos (instrumento_id);
CREATE INDEX diagnosticos_proveedor ON diagnosticos (proveedor_id);
CREATE INDEX diagnosticos_usuario ON diagnosticos (usuario_id);
CREATE INDEX diagnosticos_orden ON diagnosticos (orden_id);
CREATE INDEX diagnosticos_decidido_por ON diagnosticos (decidido_por_id);

-- Los límites se guardan con la medida: son los que valían ese día.
CREATE TABLE diagnostico_medidas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    diagnostico_id INTEGER NOT NULL REFERENCES diagnosticos(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL,
    valor REAL NOT NULL,
    unidad TEXT NOT NULL DEFAULT '',
    sentido TEXT NOT NULL DEFAULT 'sube' CHECK (sentido IN ('sube', 'baja')),
    alerta REAL,
    alarma REAL,
    -- Si es de un punto de medida de la máquina, también queda en su gráfica.
    punto_id INTEGER REFERENCES puntos_medida(id) ON DELETE SET NULL,
    lectura_id INTEGER REFERENCES lecturas(id) ON DELETE SET NULL
);
CREATE INDEX diagnostico_medidas_diagnostico ON diagnostico_medidas (diagnostico_id);
CREATE INDEX diagnostico_medidas_punto ON diagnostico_medidas (punto_id);
CREATE INDEX diagnostico_medidas_lectura ON diagnostico_medidas (lectura_id);
