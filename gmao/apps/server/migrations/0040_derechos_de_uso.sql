-- Derechos de uso y cuotas: qué partes del programa puede usar cada organización, con qué modalidad, desde cuándo y
-- hasta cuándo, y cuánto puede crecer (personas, máquinas, cuentas técnicas). No tiene nada que ver con los roles ni con
-- la facturación: una instalación sin ningún derecho puesto funciona entera, como hasta ahora.
-- Las migraciones nunca se cambian una vez publicadas: se añade otra.
-- Ver docs/ingenieria/adr/0018-derechos-de-uso-y-cuotas.md.

-- ── Modalidades ──────────────────────────────────────────────────────────────────────────────────────────────
-- Tabla maestra ampliable. ficticia = 1: los datos de la organización son de práctica (formación, demostración):
-- no cambia los catálogos comunes y su consumo no cuenta en las cuotas reales.
CREATE TABLE modalidades_uso (
    codigo TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    ficticia INTEGER NOT NULL DEFAULT 0,
    activo INTEGER NOT NULL DEFAULT 1
);
INSERT INTO modalidades_uso (codigo, nombre, ficticia) VALUES
    ('comercial', 'Comercial', 0),
    ('educativa', 'Educativa', 1),
    ('demostracion', 'Demostración', 1),
    ('evaluacion', 'Evaluación', 0),
    ('interna', 'Uso interno', 0);

-- ── Derechos de uso ──────────────────────────────────────────────────────────────────────────────────────────
-- Cada fila es una versión del derecho de una organización: un cambio añade otra con su fecha de efecto, y vale la
-- última cuya fecha ya ha llegado. Un derecho puesto en una organización vale para las de debajo que no tengan uno
-- propio. No se cambian ni se borran.
-- modulos: los módulos que se pueden usar, separados por comas; '*' = todos.
-- desde / hasta: vigencia (AAAA-MM-DD; sin hasta, indefinido). dias_gracia: después de hasta, se avisa y se sigue
-- trabajando; pasada la gracia, solo lectura (se puede mirar y exportar, no cambiar). Nunca se borra nada.
-- estado: activo | suspendido (solo lectura en el momento).
-- origen: contrato | prueba | convenio | interno.
CREATE TABLE derechos_uso (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    version INTEGER NOT NULL,
    modalidad TEXT NOT NULL REFERENCES modalidades_uso(codigo),
    modulos TEXT NOT NULL DEFAULT '*',
    desde TEXT NOT NULL,
    hasta TEXT,
    dias_gracia INTEGER NOT NULL DEFAULT 0 CHECK (dias_gracia BETWEEN 0 AND 180),
    estado TEXT NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'suspendido')),
    origen TEXT NOT NULL DEFAULT 'contrato' CHECK (origen IN ('contrato', 'prueba', 'convenio', 'interno')),
    responsable_id INTEGER REFERENCES usuarios(id),
    efectivo_desde TEXT NOT NULL,
    motivo TEXT NOT NULL,
    creado_por INTEGER REFERENCES usuarios(id),
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (organizacion_id, version)
);
CREATE INDEX derechos_uso_org ON derechos_uso (organizacion_id, efectivo_desde);

CREATE TRIGGER derechos_uso_no_se_cambian BEFORE UPDATE ON derechos_uso
BEGIN
    SELECT RAISE(ABORT, 'Un derecho de uso no se cambia: se añade una versión nueva');
END;
CREATE TRIGGER derechos_uso_no_se_borran BEFORE DELETE ON derechos_uso
BEGIN
    SELECT RAISE(ABORT, 'Un derecho de uso no se borra: se añade una versión nueva');
END;

-- ── Cuotas ───────────────────────────────────────────────────────────────────────────────────────────────────
-- Una por organización y métrica, y cuenta lo de ella y lo de las de debajo (sin las de prueba ni las ficticias).
-- metrica: personas | maquinas | cuentas_tecnicas.
-- aviso: a partir de cuánto se avisa. limite: el máximo. duro = 1: llegado el límite no se da de alta nada más
-- (no se borra nada); duro = 0: solo se informa.
CREATE TABLE cuotas (
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    metrica TEXT NOT NULL CHECK (metrica IN ('personas', 'maquinas', 'cuentas_tecnicas')),
    aviso INTEGER CHECK (aviso IS NULL OR aviso >= 0),
    limite INTEGER CHECK (limite IS NULL OR limite >= 0),
    duro INTEGER NOT NULL DEFAULT 1,
    actualizado TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (organizacion_id, metrica)
);

-- ── Medición del consumo ─────────────────────────────────────────────────────────────────────────────────────
-- Lo que se midió en cada periodo (AAAA-MM), para poder reproducirlo y conciliarlo. origen: tarea | manual.
CREATE TABLE consumo_mediciones (
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    metrica TEXT NOT NULL,
    periodo TEXT NOT NULL,
    valor INTEGER NOT NULL,
    medido TEXT NOT NULL DEFAULT (datetime('now')),
    origen TEXT NOT NULL DEFAULT 'tarea',
    PRIMARY KEY (organizacion_id, metrica, periodo)
);
-- Correcciones del consumo de un periodo (positivas o negativas), siempre con motivo. No se cambian ni se borran.
CREATE TABLE consumo_ajustes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    metrica TEXT NOT NULL,
    periodo TEXT NOT NULL,
    cantidad INTEGER NOT NULL,
    motivo TEXT NOT NULL,
    autor_id INTEGER REFERENCES usuarios(id),
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TRIGGER consumo_ajustes_no_se_cambian BEFORE UPDATE ON consumo_ajustes
BEGIN
    SELECT RAISE(ABORT, 'Una corrección del consumo no se cambia: se añade otra');
END;
CREATE TRIGGER consumo_ajustes_no_se_borran BEFORE DELETE ON consumo_ajustes
BEGIN
    SELECT RAISE(ABORT, 'Una corrección del consumo no se borra: se añade otra');
END;
CREATE INDEX consumo_ajustes_organizacion ON consumo_ajustes (organizacion_id, metrica, periodo);
