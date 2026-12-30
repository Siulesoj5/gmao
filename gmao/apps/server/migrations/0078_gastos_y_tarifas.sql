-- Gastos que no salen de una orden y tarifas fijadas. Ver docs/ingenieria/adr/0051-gastos-y-tarifas.md.
CREATE TABLE cargos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    fecha TEXT NOT NULL,
    -- cuota: la crea el programa al llegar su día. recuperacion: dinero que vuelve (un abono, una garantía).
    clase TEXT NOT NULL CHECK (clase IN ('gasto', 'cuota', 'recuperacion')),
    partida TEXT NOT NULL CHECK (partida IN ('materiales', 'externo')),
    concepto TEXT NOT NULL,
    importe REAL NOT NULL CHECK (importe >= 0),
    -- NULL: es de todo el taller.
    activo_id INTEGER REFERENCES activos(id),
    orden_id INTEGER REFERENCES ordenes(id) ON DELETE SET NULL,
    cobertura_id INTEGER REFERENCES coberturas(id) ON DELETE SET NULL,
    -- El número de la factura o del abono.
    documento TEXT NOT NULL DEFAULT '',
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    anulado TEXT,
    anulado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    anulado_motivo TEXT NOT NULL DEFAULT ''
);
CREATE INDEX cargos_org ON cargos (organizacion_id, fecha);
CREATE INDEX cargos_activo ON cargos (activo_id);
CREATE INDEX cargos_orden ON cargos (orden_id);
CREATE INDEX cargos_cobertura ON cargos (cobertura_id, fecha);
CREATE INDEX cargos_creado_por ON cargos (creado_por);
CREATE INDEX cargos_anulado_por ON cargos (anulado_por);

-- Lo que costaba la hora de cada persona cuando hizo el trabajo: subirle el sueldo no cambia lo que ya se gastó.
ALTER TABLE orden_partes ADD COLUMN coste_hora REAL;
ALTER TABLE ordenes ADD COLUMN coste_hora REAL;
UPDATE orden_partes SET coste_hora = (SELECT u.coste_hora FROM usuarios u WHERE u.id = orden_partes.usuario_id);
UPDATE ordenes SET coste_hora = (SELECT u.coste_hora FROM usuarios u WHERE u.id = ordenes.asignado_id)
WHERE estado IN ('terminada', 'cerrada');
