-- Rechazo del gasto que presupuesta un proveedor. Quien tiene el permiso económico (compras.aprobar) puede aprobarlo o
-- rechazarlo con un motivo. Un gasto rechazado sigue sin aprobar (la orden no se puede empezar) y sale de la lista de
-- gastos por aprobar hasta que quien planifica cambia el presupuesto, el proveedor o la hace interna.
-- Las migraciones nunca se cambian una vez publicadas: se añade otra.
ALTER TABLE ordenes ADD COLUMN gasto_rechazado TEXT;
ALTER TABLE ordenes ADD COLUMN gasto_rechazado_por INTEGER REFERENCES usuarios(id);
ALTER TABLE ordenes ADD COLUMN gasto_rechazo_motivo TEXT;
