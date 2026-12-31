-- Un acceso de soporte es de solo lectura salvo que la organización autorice, de forma expresa, qué puede cambiar:
-- quien da soporte pide unos permisos de escritura, con su motivo, y quien administra autoriza todos, algunos o ninguno.
-- Ver docs/ingenieria/adr/0201-soporte-con-escritura-autorizada.md.
ALTER TABLE accesos_soporte ADD COLUMN escritura_pedida TEXT CHECK (escritura_pedida IS NULL OR json_valid(escritura_pedida));
ALTER TABLE accesos_soporte ADD COLUMN escritura TEXT CHECK (escritura IS NULL OR json_valid(escritura));
