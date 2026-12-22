-- Configuración versionada: cada cambio de módulos o ajustes de una organización deja una versión con quién, cuándo,
-- por qué, qué había antes y qué hay después. Los cambios de riesgo pueden quedar pendientes de que otra persona los
-- apruebe, o programados para una fecha. Las plantillas guardan una configuración para aplicarla en otras.
-- Las migraciones nunca se cambian una vez publicadas: se añade otra.
-- Ver docs/ingenieria/adr/0017-configuracion-versionada.md.

-- ── Versiones ─────────────────────────────────────────────────────────────────────────────────────────────────
-- numero: correlativo dentro de cada organización (1, 2, 3…).
-- origen: cambio | restauracion | plantilla | programado | inicial (lo que había antes del primer cambio guardado).
-- estado: JSON con lo puesto en la propia organización después del cambio (no lo heredado):
--   {"modulos": {"almacen": {"valor": true, "obligatorio": false}}, "ajustes": {"moneda": {"valor": "EUR", ...}}}
-- cambios: JSON con la lista de lo que cambió: [{"tipo": "ajuste", "clave": "moneda", "antes": ..., "despues": ...}].
-- Las versiones no se cambian ni se borran: restaurar una crea otra nueva.
CREATE TABLE configuracion_versiones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    numero INTEGER NOT NULL,
    creada TEXT NOT NULL DEFAULT (datetime('now')),
    autor_id INTEGER REFERENCES usuarios(id),
    origen TEXT NOT NULL DEFAULT 'cambio'
        CHECK (origen IN ('cambio', 'restauracion', 'plantilla', 'programado', 'inicial')),
    motivo TEXT NOT NULL DEFAULT '',
    estado TEXT NOT NULL,
    cambios TEXT NOT NULL DEFAULT '[]',
    UNIQUE (organizacion_id, numero)
);

CREATE TRIGGER configuracion_versiones_no_se_cambian BEFORE UPDATE ON configuracion_versiones
BEGIN
    SELECT RAISE(ABORT, 'Una versión de la configuración no se puede cambiar');
END;
CREATE TRIGGER configuracion_versiones_no_se_borran BEFORE DELETE ON configuracion_versiones
BEGIN
    SELECT RAISE(ABORT, 'Una versión de la configuración no se puede borrar');
END;

-- ── Cambios pendientes y programados ─────────────────────────────────────────────────────────────────────────
-- peticion: JSON con lo pedido, igual que el cuerpo de PUT /api/organizaciones/:id/configuracion.
-- estado: pendiente (espera aprobación) | aprobado (espera su fecha) | aplicado | rechazado | anulado | fallido
--   (al aplicarlo ya no se podía: por ejemplo, lo impuso una organización de arriba entretanto).
-- efectivo_desde: fecha (AAAA-MM-DD) a partir de la cual se aplica; sin fecha, en cuanto se apruebe.
-- origen: cambio (a mano) | restauracion (de una versión) | plantilla.
CREATE TABLE configuracion_cambios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    solicitado_por INTEGER NOT NULL REFERENCES usuarios(id),
    solicitado TEXT NOT NULL DEFAULT (datetime('now')),
    motivo TEXT NOT NULL,
    peticion TEXT NOT NULL,
    resumen TEXT NOT NULL DEFAULT '',
    origen TEXT NOT NULL DEFAULT 'cambio' CHECK (origen IN ('cambio', 'restauracion', 'plantilla')),
    requiere_aprobacion INTEGER NOT NULL DEFAULT 1,
    efectivo_desde TEXT,
    estado TEXT NOT NULL DEFAULT 'pendiente'
        CHECK (estado IN ('pendiente', 'aprobado', 'aplicado', 'rechazado', 'anulado', 'fallido')),
    revisado_por INTEGER REFERENCES usuarios(id),
    revisado TEXT,
    nota TEXT NOT NULL DEFAULT '',
    aplicado TEXT,
    version_id INTEGER REFERENCES configuracion_versiones(id)
);
CREATE INDEX configuracion_cambios_estado ON configuracion_cambios (estado, efectivo_desde);
CREATE INDEX configuracion_cambios_org ON configuracion_cambios (organizacion_id, estado);

-- ── Plantillas ───────────────────────────────────────────────────────────────────────────────────────────────
-- Una plantilla es de una organización y se puede usar en ella y en las de debajo. contenido: mismo JSON que
-- configuracion_versiones.estado. No se borran: se archivan.
CREATE TABLE plantillas_configuracion (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    nombre TEXT NOT NULL,
    descripcion TEXT NOT NULL DEFAULT '',
    contenido TEXT NOT NULL,
    creada_por INTEGER REFERENCES usuarios(id),
    creada TEXT NOT NULL DEFAULT (datetime('now')),
    activa INTEGER NOT NULL DEFAULT 1,
    UNIQUE (organizacion_id, nombre)
);
