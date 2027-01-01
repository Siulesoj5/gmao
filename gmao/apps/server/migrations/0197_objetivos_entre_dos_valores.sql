-- Un objetivo puede ser estar entre dos valores. Ver docs/ingenieria/adr/0135-objetivos-entre-dos-valores.md.
-- Con `hasta`, el objetivo va de `meta` a `hasta`, y `limite` dice cuánto se puede salir antes de ir mal.
ALTER TABLE indicador_objetivos ADD COLUMN hasta REAL CHECK (hasta IS NULL OR hasta > meta);
ALTER TABLE indicador_cierres ADD COLUMN meta_hasta REAL;
