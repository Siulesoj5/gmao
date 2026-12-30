-- Roles propios de cada organización (ver docs/ingenieria/adr/0030-roles-propios.md).
-- Un rol propio parte de una plantilla (uno de los roles del programa) y le añade o le quita permisos. Cambiarlo no
-- cambia la plantilla ni los roles propios de otras organizaciones. Lo ven y lo usan la organización y las de debajo.
CREATE TABLE roles_propios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    nombre TEXT NOT NULL,
    plantilla TEXT NOT NULL CHECK (plantilla IN ('administrador', 'responsable', 'tecnico', 'operador', 'consulta')),
    descripcion TEXT NOT NULL DEFAULT '',
    activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
    creado_por INTEGER REFERENCES usuarios(id),
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    actualizado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (organizacion_id, nombre)
);

-- Lo que el rol cambia de su plantilla: concedido = 1 lo añade, 0 lo quita.
CREATE TABLE rol_propio_permisos (
    rol_id INTEGER NOT NULL REFERENCES roles_propios(id) ON DELETE CASCADE,
    permiso TEXT NOT NULL,
    concedido INTEGER NOT NULL CHECK (concedido IN (0, 1)),
    PRIMARY KEY (rol_id, permiso)
);

-- El rol propio de cada relación; sin él, vale el rol de la relación tal cual.
ALTER TABLE relaciones ADD COLUMN rol_propio_id INTEGER REFERENCES roles_propios(id);
CREATE INDEX relaciones_rol_propio ON relaciones (rol_propio_id);
