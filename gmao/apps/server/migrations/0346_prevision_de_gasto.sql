-- Lo que costará el mantenimiento los próximos años y qué pasaría si cambian los precios o las averías (ADR 0196).
-- Cada previsión guarda las cuentas del día en que se hizo: después no cambia, se hace otra.
CREATE TABLE previsiones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    notas TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX previsiones_organizacion ON previsiones (organizacion_id);
CREATE INDEX previsiones_usuario ON previsiones (usuario_id);
-- En euros de cuando se hizo.
CREATE TABLE prevision_lineas (
    prevision_id INTEGER NOT NULL REFERENCES previsiones(id) ON DELETE CASCADE,
    anio INTEGER NOT NULL,
    concepto TEXT NOT NULL CHECK (concepto IN ('preventivo', 'contratos', 'averias', 'mejoras', 'otros')),
    mano_obra REAL NOT NULL,
    materiales REAL NOT NULL,
    externo REAL NOT NULL,
    PRIMARY KEY (prevision_id, anio, concepto)
);
CREATE TABLE prevision_escenarios (
    prevision_id INTEGER NOT NULL REFERENCES previsiones(id) ON DELETE CASCADE,
    orden INTEGER NOT NULL,
    nombre TEXT NOT NULL,
    -- Lo que sube cada año, en %. Negativo: baja.
    mano_obra REAL NOT NULL CHECK (mano_obra BETWEEN -50 AND 100),
    materiales REAL NOT NULL CHECK (materiales BETWEEN -50 AND 100),
    externo REAL NOT NULL CHECK (externo BETWEEN -50 AND 100),
    -- Cuánto más que hasta ahora se gastaría en averías, en %.
    averias REAL NOT NULL CHECK (averias BETWEEN -100 AND 300),
    -- Lo que se guarda aparte para lo que no se espera, en % del total.
    imprevistos REAL NOT NULL CHECK (imprevistos BETWEEN 0 AND 100),
    PRIMARY KEY (prevision_id, orden)
);
