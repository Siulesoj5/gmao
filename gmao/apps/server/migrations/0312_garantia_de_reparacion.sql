-- La reparación que da la garantía, si sale de una. Ver docs/ingenieria/adr/0152-averias-que-vuelven.md.
ALTER TABLE coberturas ADD COLUMN orden_id INTEGER REFERENCES ordenes(id) ON DELETE SET NULL;
CREATE INDEX coberturas_orden ON coberturas (orden_id);
