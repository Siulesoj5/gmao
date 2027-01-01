-- Varias órdenes para una avería y una orden para varias. Ver docs/ingenieria/adr/0121-varias-ordenes-para-una-averia.md
CREATE TABLE orden_vinculos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    averia_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    otra_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    -- «relacionada» no dice que sea el mismo fallo: solo que conviene mirarlas juntas.
    tipo TEXT NOT NULL CHECK (tipo IN ('diagnostico', 'contencion', 'reparacion', 'verificacion', 'relacionada')),
    -- La avería no se cierra hasta que la otra esté cerrada.
    frena INTEGER NOT NULL DEFAULT 0 CHECK (frena IN (0, 1)),
    motivo TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (averia_id, otra_id),
    CHECK (averia_id <> otra_id),
    CHECK (frena = 0 OR tipo <> 'relacionada')
);
CREATE INDEX orden_vinculos_otra ON orden_vinculos (otra_id);
CREATE INDEX orden_vinculos_usuario ON orden_vinculos (usuario_id);

-- La avería de la que es parte: el fallo se cuenta una vez, en esa.
ALTER TABLE ordenes ADD COLUMN parte_de INTEGER REFERENCES ordenes(id) ON DELETE SET NULL;
CREATE INDEX ordenes_parte_de ON ordenes (parte_de);
