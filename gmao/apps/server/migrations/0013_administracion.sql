-- Fundamentos de la administración: auditoría ampliada e inalterable, ajustes y módulos obligatorios, permisos
-- propios temporales, responsable y versión de cada organización, y aprobaciones del gasto por personas distintas.
-- Las migraciones nunca se cambian una vez publicadas: se añade otra.
-- Ver docs/ingenieria/adr/0013-fundamentos-de-la-administracion.md.

-- ── Auditoría ─────────────────────────────────────────────────────────────────────────────────────────────────
-- modulo: de qué parte del programa es (organizaciones, usuarios, sesion, soporte, ordenes…).
-- objeto: sobre qué se hizo, como «tipo:id» (usuario:12, orden:40, organizacion:3).
-- resultado: ok | denegado | error.
-- motivo: el que da quien lo hace, cuando se pide.
-- iniciador: persona | soporte | sistema (una tarea programada) | vista (un administrador en la «vista de usuario»).
-- actuando_por: en la «vista de usuario» o en el soporte, la persona real que está detrás.
-- correlacion: identificador de la petición, para unir los apuntes de una misma operación.
-- entorno: produccion | prueba, el de la organización en el momento del apunte.
ALTER TABLE auditoria ADD COLUMN modulo TEXT NOT NULL DEFAULT '';
ALTER TABLE auditoria ADD COLUMN objeto TEXT NOT NULL DEFAULT '';
ALTER TABLE auditoria ADD COLUMN resultado TEXT NOT NULL DEFAULT 'ok';
ALTER TABLE auditoria ADD COLUMN motivo TEXT NOT NULL DEFAULT '';
ALTER TABLE auditoria ADD COLUMN iniciador TEXT NOT NULL DEFAULT 'persona';
ALTER TABLE auditoria ADD COLUMN actuando_por INTEGER;
ALTER TABLE auditoria ADD COLUMN correlacion TEXT NOT NULL DEFAULT '';
ALTER TABLE auditoria ADD COLUMN entorno TEXT NOT NULL DEFAULT 'produccion';
CREATE INDEX auditoria_accion ON auditoria (organizacion_id, accion, creado);

-- Los apuntes no se cambian ni se borran: ni desde la aplicación ni con una sentencia suelta. Esto impide también
-- borrar físicamente a una persona con apuntes (se da de baja), y así el historial sigue diciendo quién hizo qué.
CREATE TRIGGER auditoria_no_se_cambia BEFORE UPDATE ON auditoria
BEGIN
    SELECT RAISE(ABORT, 'La auditoría no se puede cambiar');
END;
CREATE TRIGGER auditoria_no_se_borra BEFORE DELETE ON auditoria
BEGIN
    SELECT RAISE(ABORT, 'La auditoría no se puede borrar');
END;

-- ── Configuración obligatoria ─────────────────────────────────────────────────────────────────────────────────
-- obligatorio = 1: el valor se impone a todas las organizaciones que cuelgan de esta; no lo pueden cambiar.
ALTER TABLE organizacion_ajustes ADD COLUMN obligatorio INTEGER NOT NULL DEFAULT 0;
ALTER TABLE organizacion_modulos ADD COLUMN obligatorio INTEGER NOT NULL DEFAULT 0;

-- ── Organizaciones: responsable y versión ─────────────────────────────────────────────────────────────────────
-- responsable_id: la persona que responde de la organización. Hace falta para activarla.
-- version: sube con cada cambio de datos, para que dos personas que editan a la vez no se pisen sin saberlo.
ALTER TABLE organizaciones ADD COLUMN responsable_id INTEGER REFERENCES usuarios(id);
ALTER TABLE organizaciones ADD COLUMN version INTEGER NOT NULL DEFAULT 1;

-- ── Permisos propios temporales ───────────────────────────────────────────────────────────────────────────────
-- hasta: a partir de este momento (UTC) deja de valer, sin tocar el rol. NULL: no caduca.
-- motivo: por qué se concede (obligatorio si caduca). concedido_por: quién lo puso.
ALTER TABLE usuario_permisos ADD COLUMN hasta TEXT;
ALTER TABLE usuario_permisos ADD COLUMN motivo TEXT NOT NULL DEFAULT '';
ALTER TABLE usuario_permisos ADD COLUMN concedido_por INTEGER REFERENCES usuarios(id);

-- ── Aprobación del gasto por personas distintas ───────────────────────────────────────────────────────────────
-- presupuesto_por: quien puso el presupuesto del proveedor; no puede aprobar su propio gasto.
ALTER TABLE ordenes ADD COLUMN presupuesto_por INTEGER REFERENCES usuarios(id);

-- Cada aprobación de un gasto, con el importe aprobado. Si el importe cambia, las aprobaciones anteriores dejan de
-- contar. Una misma persona solo cuenta una vez para el mismo importe.
CREATE TABLE aprobaciones_gasto (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
    importe REAL NOT NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (orden_id, usuario_id, importe)
);
