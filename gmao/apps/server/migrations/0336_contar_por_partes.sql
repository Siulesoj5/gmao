-- Cada cuántos días se cuenta cada repuesto, según lo que importa. NULL: ese grupo no se cuenta por partes.
CREATE TABLE almacen_ciclos (
    organizacion_id INTEGER PRIMARY KEY REFERENCES organizaciones (id) ON DELETE CASCADE,
    dias_criticos INTEGER CHECK (dias_criticos BETWEEN 1 AND 1825),
    dias_a INTEGER CHECK (dias_a BETWEEN 1 AND 1825),
    dias_b INTEGER CHECK (dias_b BETWEEN 1 AND 1825),
    dias_c INTEGER CHECK (dias_c BETWEEN 1 AND 1825),
    dias_resto INTEGER CHECK (dias_resto BETWEEN 1 AND 1825)
);
