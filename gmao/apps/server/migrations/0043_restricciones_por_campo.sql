-- Restricciones por campo (ver docs/ingenieria/adr/0031-restricciones-por-campo.md). Quien administra una organización
-- dice qué permiso hace falta para ver o para cambiar un campo concreto (el número de serie de las máquinas, su valor
-- de reposición, el coste por hora de las personas). Vale en la organización y en las de debajo, salvo que una de
-- ellas ponga la suya. Sin permiso para verlo, el campo no sale en ninguna respuesta ni en los datos; sin permiso para
-- cambiarlo, el servidor no deja cambiarlo aunque se pueda cambiar el resto.
CREATE TABLE restricciones_campo (
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    recurso TEXT NOT NULL,
    campo TEXT NOT NULL,
    ver TEXT,
    cambiar TEXT,
    motivo TEXT NOT NULL DEFAULT '',
    puesta_por INTEGER REFERENCES usuarios(id),
    puesta TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (organizacion_id, recurso, campo),
    CHECK (ver IS NOT NULL OR cambiar IS NOT NULL)
);
