-- Hablar con quien avisa y unir avisos repetidos. Ver docs/ingenieria/adr/0034-hablar-con-quien-avisa.md.
ALTER TABLE ordenes ADD COLUMN estado_observado TEXT NOT NULL DEFAULT '';
-- Desde cuándo pasa, si quien avisa lo sabe. Vacío no es «ahora».
ALTER TABLE ordenes ADD COLUMN detectada TEXT;
ALTER TABLE ordenes ADD COLUMN duplicada_de INTEGER REFERENCES ordenes(id) ON DELETE SET NULL;
-- Desde cuándo se espera a que conteste quien avisó.
ALTER TABLE ordenes ADD COLUMN espera_respuesta TEXT;
CREATE INDEX ordenes_duplicada_de ON ordenes (duplicada_de);

-- `tipo`: 'mensaje' y 'pregunta' los ve quien avisó; 'nota' es solo para mantenimiento.
CREATE TABLE orden_mensajes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('mensaje', 'pregunta', 'nota')),
    texto TEXT NOT NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX orden_mensajes_orden ON orden_mensajes (orden_id, id);
