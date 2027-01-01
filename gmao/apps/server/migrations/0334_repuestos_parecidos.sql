-- Por qué se ha dado de alta un repuesto que se parece a otro que ya estaba.
-- Ver docs/ingenieria/adr/0180-avisar-de-repuestos-parecidos.md.
ALTER TABLE repuestos ADD COLUMN parecido_motivo TEXT NOT NULL DEFAULT '';
