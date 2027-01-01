-- Cómo numera cada organización sus no conformidades, sus auditorías y sus controles.
CREATE TABLE numeraciones (
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    clase TEXT NOT NULL CHECK (clase IN ('no_conformidad', 'auditoria', 'control')),
    prefijo TEXT NOT NULL DEFAULT '',
    con_anio INTEGER NOT NULL DEFAULT 0,
    cifras INTEGER NOT NULL DEFAULT 3 CHECK (cifras BETWEEN 1 AND 5),
    PRIMARY KEY (organizacion_id, clase)
);

-- Por dónde va cada serie. Volver a un comienzo de antes sigue su cuenta: un número no se da dos veces.
CREATE TABLE numeracion_series (
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    clase TEXT NOT NULL CHECK (clase IN ('no_conformidad', 'auditoria', 'control')),
    serie TEXT NOT NULL,
    ultimo INTEGER NOT NULL,
    PRIMARY KEY (organizacion_id, clase, serie)
);

-- Las que ya hay se quedan con el número que tenían.
ALTER TABLE no_conformidades ADD COLUMN referencia TEXT NOT NULL DEFAULT '';
UPDATE no_conformidades SET referencia = CAST(id AS TEXT);
CREATE UNIQUE INDEX no_conformidades_referencia ON no_conformidades (organizacion_id, referencia) WHERE referencia <> '';
ALTER TABLE calidad_auditorias ADD COLUMN referencia TEXT NOT NULL DEFAULT '';
UPDATE calidad_auditorias SET referencia = CAST(id AS TEXT);
CREATE UNIQUE INDEX calidad_auditorias_referencia ON calidad_auditorias (organizacion_id, referencia) WHERE referencia <> '';
ALTER TABLE controles ADD COLUMN referencia TEXT NOT NULL DEFAULT '';
UPDATE controles SET referencia = CAST(id AS TEXT);
CREATE UNIQUE INDEX controles_referencia ON controles (organizacion_id, referencia) WHERE referencia <> '';
INSERT INTO numeracion_series (organizacion_id, clase, serie, ultimo)
SELECT organizacion_id, 'no_conformidad', '', MAX(id) FROM no_conformidades GROUP BY organizacion_id
UNION ALL SELECT organizacion_id, 'auditoria', '', MAX(id) FROM calidad_auditorias GROUP BY organizacion_id
UNION ALL SELECT organizacion_id, 'control', '', MAX(id) FROM controles GROUP BY organizacion_id;

-- El número lo pone la base de datos al guardar, venga de la pantalla que venga: dos a la vez no pueden llevar el mismo.
CREATE TRIGGER no_conformidades_numerar AFTER INSERT ON no_conformidades WHEN NEW.referencia = ''
BEGIN
    INSERT INTO numeracion_series (organizacion_id, clase, serie, ultimo)
    VALUES (NEW.organizacion_id, 'no_conformidad', COALESCE((SELECT prefijo || CASE con_anio WHEN 1 THEN substr(NEW.creado, 1, 4) || '-' ELSE '' END
        FROM numeraciones WHERE organizacion_id = NEW.organizacion_id AND clase = 'no_conformidad'), ''), 1)
    ON CONFLICT (organizacion_id, clase, serie) DO UPDATE SET ultimo = ultimo + 1;
    UPDATE no_conformidades SET referencia = (
        SELECT s.serie || printf('%0*d', COALESCE((SELECT cifras FROM numeraciones
            WHERE organizacion_id = NEW.organizacion_id AND clase = 'no_conformidad'), 1), s.ultimo)
        FROM numeracion_series s WHERE s.organizacion_id = NEW.organizacion_id AND s.clase = 'no_conformidad' AND s.serie = COALESCE((SELECT prefijo || CASE con_anio WHEN 1 THEN substr(NEW.creado, 1, 4) || '-' ELSE '' END
        FROM numeraciones WHERE organizacion_id = NEW.organizacion_id AND clase = 'no_conformidad'), '')
    ) WHERE id = NEW.id;
END;
CREATE TRIGGER calidad_auditorias_numerar AFTER INSERT ON calidad_auditorias WHEN NEW.referencia = ''
BEGIN
    INSERT INTO numeracion_series (organizacion_id, clase, serie, ultimo)
    VALUES (NEW.organizacion_id, 'auditoria', COALESCE((SELECT prefijo || CASE con_anio WHEN 1 THEN substr(NEW.creado, 1, 4) || '-' ELSE '' END
        FROM numeraciones WHERE organizacion_id = NEW.organizacion_id AND clase = 'auditoria'), ''), 1)
    ON CONFLICT (organizacion_id, clase, serie) DO UPDATE SET ultimo = ultimo + 1;
    UPDATE calidad_auditorias SET referencia = (
        SELECT s.serie || printf('%0*d', COALESCE((SELECT cifras FROM numeraciones
            WHERE organizacion_id = NEW.organizacion_id AND clase = 'auditoria'), 1), s.ultimo)
        FROM numeracion_series s WHERE s.organizacion_id = NEW.organizacion_id AND s.clase = 'auditoria' AND s.serie = COALESCE((SELECT prefijo || CASE con_anio WHEN 1 THEN substr(NEW.creado, 1, 4) || '-' ELSE '' END
        FROM numeraciones WHERE organizacion_id = NEW.organizacion_id AND clase = 'auditoria'), '')
    ) WHERE id = NEW.id;
END;
CREATE TRIGGER controles_numerar AFTER INSERT ON controles WHEN NEW.referencia = ''
BEGIN
    INSERT INTO numeracion_series (organizacion_id, clase, serie, ultimo)
    VALUES (NEW.organizacion_id, 'control', COALESCE((SELECT prefijo || CASE con_anio WHEN 1 THEN substr(NEW.creado, 1, 4) || '-' ELSE '' END
        FROM numeraciones WHERE organizacion_id = NEW.organizacion_id AND clase = 'control'), ''), 1)
    ON CONFLICT (organizacion_id, clase, serie) DO UPDATE SET ultimo = ultimo + 1;
    UPDATE controles SET referencia = (
        SELECT s.serie || printf('%0*d', COALESCE((SELECT cifras FROM numeraciones
            WHERE organizacion_id = NEW.organizacion_id AND clase = 'control'), 1), s.ultimo)
        FROM numeracion_series s WHERE s.organizacion_id = NEW.organizacion_id AND s.clase = 'control' AND s.serie = COALESCE((SELECT prefijo || CASE con_anio WHEN 1 THEN substr(NEW.creado, 1, 4) || '-' ELSE '' END
        FROM numeraciones WHERE organizacion_id = NEW.organizacion_id AND clase = 'control'), '')
    ) WHERE id = NEW.id;
END;
