-- Para qué modelos y números de serie vale un documento, y para qué máquinas no.
-- Ver docs/ingenieria/adr/0130-documentos-por-modelo-y-serie.md.
-- `serie_desde` y `serie_hasta` son lo que se escribió; `prefijo`, `desde` y `hasta`, lo mismo ya separado.
CREATE TABLE documento_modelos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    documento_id INTEGER NOT NULL REFERENCES documentos(id) ON DELETE CASCADE,
    modelo_id INTEGER NOT NULL REFERENCES modelos_maquina(id) ON DELETE CASCADE,
    serie_desde TEXT NOT NULL DEFAULT '',
    serie_hasta TEXT NOT NULL DEFAULT '',
    prefijo TEXT NOT NULL DEFAULT '',
    desde INTEGER,
    hasta INTEGER
);
CREATE INDEX documento_modelos_documento ON documento_modelos (documento_id);
CREATE INDEX documento_modelos_modelo ON documento_modelos (modelo_id);

CREATE TABLE documento_exclusiones (
    documento_id INTEGER NOT NULL REFERENCES documentos(id) ON DELETE CASCADE,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    PRIMARY KEY (documento_id, activo_id)
);
CREATE INDEX documento_exclusiones_activo ON documento_exclusiones (activo_id);
