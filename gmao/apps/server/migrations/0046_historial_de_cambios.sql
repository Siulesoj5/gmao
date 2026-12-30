-- Historial de cambios con los valores de antes y de después: cada apunte de la auditoría puede llevar la lista de
-- campos que cambiaron (JSON: campo, nombre, antes, después). Con él se compara cómo estaba una cosa en dos versiones.
-- Los apuntes siguen sin poder cambiarse ni borrarse.
ALTER TABLE auditoria ADD COLUMN cambios TEXT NOT NULL DEFAULT '';
CREATE INDEX auditoria_objeto ON auditoria (organizacion_id, objeto, id);
