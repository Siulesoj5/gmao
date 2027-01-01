-- Lo que cobra el proveedor cada vez que hace el plan; vacío, no se sabe.
-- Ver docs/ingenieria/adr/0109-coste-previsto-de-los-planes.md.
ALTER TABLE planes ADD COLUMN coste_servicio REAL CHECK (coste_servicio IS NULL OR coste_servicio >= 0);
