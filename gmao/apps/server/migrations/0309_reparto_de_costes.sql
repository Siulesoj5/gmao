-- El coste de una orden repartido entre máquinas o centros de coste. Ver docs/ingenieria/adr/0148-reparto-de-costes.md.
CREATE TABLE orden_repartos (
    orden_id INTEGER PRIMARY KEY REFERENCES ordenes(id) ON DELETE CASCADE,
    motivo TEXT NOT NULL,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL
);
CREATE INDEX orden_repartos_usuario ON orden_repartos (usuario_id);

-- Entre todas las partes de una orden suman 100. Lo comprueba el servidor.
CREATE TABLE orden_reparto_partes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orden_id INTEGER NOT NULL REFERENCES orden_repartos(orden_id) ON DELETE CASCADE,
    activo_id INTEGER REFERENCES activos(id),
    centro_coste TEXT REFERENCES centros_coste(codigo),
    pct REAL NOT NULL CHECK (pct > 0 AND pct <= 100),
    CHECK ((activo_id IS NULL) <> (centro_coste IS NULL))
);
CREATE INDEX orden_reparto_partes_orden ON orden_reparto_partes (orden_id);
CREATE INDEX orden_reparto_partes_activo ON orden_reparto_partes (activo_id);
CREATE INDEX orden_reparto_partes_centro ON orden_reparto_partes (centro_coste);
