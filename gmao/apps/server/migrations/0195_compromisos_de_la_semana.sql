-- Lo que se acuerda con condición. Ver docs/ingenieria/adr/0133-firme-o-con-condicion.md.
-- Lo que le faltaba a la orden al acordarla, separado por comas. Vacío: firme. Sin valor: se acordó antes de guardarse.
ALTER TABLE semana_ordenes ADD COLUMN condicion TEXT;
-- Cuándo hay que mirar si ya está lista, quién lo sigue y qué pasa si no llega.
ALTER TABLE semana_ordenes ADD COLUMN control TEXT;
ALTER TABLE semana_ordenes ADD COLUMN responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE semana_ordenes ADD COLUMN riesgo TEXT NOT NULL DEFAULT '';
CREATE INDEX semana_ordenes_responsable ON semana_ordenes (responsable_id);
CREATE INDEX semana_ordenes_control ON semana_ordenes (control) WHERE control IS NOT NULL;
