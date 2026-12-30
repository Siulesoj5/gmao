-- Cuota de almacenamiento: lo que ocupan los archivos adjuntos (de órdenes, máquinas y documentos) de una
-- organización y las de debajo, en MB (1 MB = 1.048.576 bytes). Como las demás cuotas, puede avisar, informar o
-- bloquear: con un límite duro no se guarda un archivo que lo pase, y no se borra nada de lo que ya hay.
-- SQLite no deja cambiar una restricción CHECK, así que la tabla de cuotas se rehace con la métrica nueva.
CREATE TABLE cuotas_nueva (
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    metrica TEXT NOT NULL CHECK (metrica IN ('personas', 'maquinas', 'cuentas_tecnicas', 'almacenamiento')),
    aviso INTEGER CHECK (aviso IS NULL OR aviso >= 0),
    limite INTEGER CHECK (limite IS NULL OR limite >= 0),
    duro INTEGER NOT NULL DEFAULT 1,
    actualizado TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (organizacion_id, metrica)
);
INSERT INTO cuotas_nueva (organizacion_id, metrica, aviso, limite, duro, actualizado)
    SELECT organizacion_id, metrica, aviso, limite, duro, actualizado FROM cuotas;
DROP TABLE cuotas;
ALTER TABLE cuotas_nueva RENAME TO cuotas;
