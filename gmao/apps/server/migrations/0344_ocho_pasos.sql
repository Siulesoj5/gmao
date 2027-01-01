-- Resolver una no conformidad en equipo y en ocho pasos, el método 8D (ADR 0193). Lo que ya se apuntaba (qué pasó, qué se
-- hizo enseguida, la causa y las acciones) sigue en su sitio: aquí solo va lo que faltaba. Dejar de seguirlo no lo borra.
CREATE TABLE no_conformidad_ocho (
    no_conformidad_id INTEGER PRIMARY KEY REFERENCES no_conformidades(id) ON DELETE CASCADE,
    activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
    -- Qué se cambia para que no vuelva a pasar, ni aquí ni en otras máquinas; y lo que se ha aprendido.
    prevencion TEXT NOT NULL DEFAULT '',
    lecciones TEXT NOT NULL DEFAULT ''
);
CREATE TABLE no_conformidad_equipo (
    no_conformidad_id INTEGER NOT NULL REFERENCES no_conformidades(id) ON DELETE CASCADE,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    papel TEXT NOT NULL DEFAULT '',
    lidera INTEGER NOT NULL DEFAULT 0 CHECK (lidera IN (0, 1)),
    PRIMARY KEY (no_conformidad_id, usuario_id)
);
CREATE INDEX no_conformidad_equipo_usuario ON no_conformidad_equipo (usuario_id);
