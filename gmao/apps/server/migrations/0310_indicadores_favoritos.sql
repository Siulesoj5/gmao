-- Los indicadores que cada persona quiere ver primero. Ver docs/ingenieria/adr/0150-indicadores-favoritos.md.
CREATE TABLE indicador_favoritos (
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    indicador TEXT NOT NULL,
    PRIMARY KEY (usuario_id, organizacion_id, indicador)
);
CREATE INDEX indicador_favoritos_org ON indicador_favoritos (organizacion_id);
