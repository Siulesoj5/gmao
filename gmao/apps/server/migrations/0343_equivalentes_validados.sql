-- Un repuesto que sirve en lugar de otro se propone y alguien lo da por bueno (ADR 0190): en qué sentido, con qué
-- condiciones, en qué máquinas y hasta cuándo. Los que ya había se dieron por buenos al ponerlos y siguen valiendo.
ALTER TABLE repuesto_equivalentes ADD COLUMN sentido TEXT NOT NULL DEFAULT 'ambos'
    CHECK (sentido IN ('ambos', 'a_por_b', 'b_por_a'));
ALTER TABLE repuesto_equivalentes ADD COLUMN estado TEXT NOT NULL DEFAULT 'valida'
    CHECK (estado IN ('propuesta', 'valida', 'rechazada', 'revocada'));
ALTER TABLE repuesto_equivalentes ADD COLUMN condiciones TEXT NOT NULL DEFAULT '';
ALTER TABLE repuesto_equivalentes ADD COLUMN hasta TEXT;
ALTER TABLE repuesto_equivalentes ADD COLUMN propuesta TEXT;
ALTER TABLE repuesto_equivalentes ADD COLUMN propuesta_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE repuesto_equivalentes ADD COLUMN decidida TEXT;
ALTER TABLE repuesto_equivalentes ADD COLUMN decidida_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE repuesto_equivalentes ADD COLUMN motivo TEXT NOT NULL DEFAULT '';
CREATE INDEX repuesto_equivalentes_propuesta_por ON repuesto_equivalentes (propuesta_por);
CREATE INDEX repuesto_equivalentes_decidida_por ON repuesto_equivalentes (decidida_por);

-- Las máquinas en las que vale. Sin ninguna, vale en todas.
CREATE TABLE repuesto_equivalente_maquinas (
    repuesto_a INTEGER NOT NULL,
    repuesto_b INTEGER NOT NULL,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    PRIMARY KEY (repuesto_a, repuesto_b, activo_id),
    FOREIGN KEY (repuesto_a, repuesto_b) REFERENCES repuesto_equivalentes(repuesto_a, repuesto_b) ON DELETE CASCADE
);
CREATE INDEX repuesto_equivalente_maquinas_activo ON repuesto_equivalente_maquinas (activo_id);

-- Lo que se reserva en lugar de otra cosa dice de cuál.
ALTER TABLE orden_reservas ADD COLUMN en_lugar_de INTEGER REFERENCES repuestos(id) ON DELETE SET NULL;
CREATE INDEX orden_reservas_en_lugar_de ON orden_reservas (en_lugar_de);
