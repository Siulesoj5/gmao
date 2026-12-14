-- Órdenes de trabajo (OT) y su historial.

-- tipo: correctiva | preventiva | mejora
-- prioridad: 1 (urgente) a 4 (cuando se pueda)
-- estado: aviso | pendiente | asignada | en_curso | en_espera | terminada | cerrada | cancelada
--   (ver features/ordenes/domain/estados.ts)
CREATE TABLE ordenes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activo_id INTEGER NOT NULL REFERENCES activos(id),
    plan_id INTEGER,
    tipo TEXT NOT NULL,
    prioridad INTEGER NOT NULL DEFAULT 3,
    estado TEXT NOT NULL,
    titulo TEXT NOT NULL,
    descripcion TEXT NOT NULL DEFAULT '',
    especialidad TEXT NOT NULL DEFAULT '',
    solicitante_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    asignado_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creada TEXT NOT NULL DEFAULT (datetime('now')),
    inicio TEXT,
    fin TEXT,
    -- Cierre: lo que se hizo y la clasificación del fallo con la taxonomía.
    trabajo_realizado TEXT NOT NULL DEFAULT '',
    horas_trabajo REAL,
    horas_parada REAL,
    coste_materiales REAL,
    elemento_id INTEGER REFERENCES tax_elementos(id),
    modo TEXT REFERENCES tax_modos(codigo),
    mecanismo TEXT REFERENCES tax_mecanismos(codigo),
    causa TEXT REFERENCES tax_causas(codigo),
    deteccion TEXT REFERENCES tax_deteccion(codigo),
    -- Horas de uso del activo al fallar: el dato que necesitan los modelos de fiabilidad.
    horas_uso_fallo REAL
);
CREATE INDEX ordenes_estado ON ordenes (estado);
CREATE INDEX ordenes_activo ON ordenes (activo_id, creada);
CREATE INDEX ordenes_asignado ON ordenes (asignado_id, estado);

-- Cada cambio de estado, quién lo hizo y por qué.
CREATE TABLE ordenes_historial (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    de TEXT,
    a TEXT NOT NULL,
    comentario TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
