-- Personalizar la interfaz por niveles: la organización central para todas (global), cada organización y cada unidad
-- que cuelga de ella, para todos o para un perfil (rol). Solo es presentación: qué pantallas no salen en el menú y
-- cuál se abre al entrar. El servidor sigue decidiendo qué se puede hacer, se vea o no en el menú.
-- Ver docs/ingenieria/adr/0202-personalizacion-por-niveles.md.
CREATE TABLE personalizacion_interfaz (
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones (id),
    -- '' para todos los perfiles; si no, el rol al que se aplica.
    perfil TEXT NOT NULL DEFAULT '',
    -- Las pantallas que no salen en el menú: ["/costes", …].
    ocultas TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(ocultas)),
    -- La pantalla que se abre al entrar, o NULL para la de siempre.
    inicio TEXT,
    cambiada TEXT NOT NULL,
    cambiada_por INTEGER REFERENCES usuarios (id),
    PRIMARY KEY (organizacion_id, perfil)
);
