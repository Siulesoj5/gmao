-- Ámbitos de entorno: para qué es cada entorno que no es de producción. Ver docs/ingenieria/adr/0068-ambitos-de-entorno.md.
-- `entorno` sigue diciendo lo que importa para la seguridad (producción o no). `ambito_entorno` dice para qué es:
-- desarrollo, pruebas, preproducción, formación o simulación. Una organización de producción es siempre «produccion».
ALTER TABLE organizaciones ADD COLUMN ambito_entorno TEXT NOT NULL DEFAULT 'produccion';
UPDATE organizaciones SET ambito_entorno = 'pruebas' WHERE entorno = 'prueba';

-- Al crear, un ámbito que no cuadra se rechaza. Un entorno de prueba sin ámbito toma el de su madre si también es de
-- prueba (lo que cuelga de un entorno de prueba es del mismo ámbito) o, si no, «pruebas».
CREATE TRIGGER organizaciones_ambito_al_crear BEFORE INSERT ON organizaciones
WHEN NOT (
    NEW.ambito_entorno = 'produccion'
    OR (NEW.entorno = 'prueba' AND NEW.ambito_entorno IN ('desarrollo', 'pruebas', 'preproduccion', 'formacion', 'simulacion'))
)
BEGIN
    SELECT RAISE(ABORT, 'El ámbito no cuadra con el entorno');
END;
CREATE TRIGGER organizaciones_ambito_por_defecto AFTER INSERT ON organizaciones
WHEN NEW.entorno = 'prueba' AND NEW.ambito_entorno = 'produccion'
BEGIN
    UPDATE organizaciones
       SET ambito_entorno = COALESCE(
           (SELECT m.ambito_entorno FROM organizaciones m WHERE m.id = NEW.padre_id AND m.entorno = 'prueba'), 'pruebas')
     WHERE id = NEW.id;
END;
CREATE TRIGGER organizaciones_ambito_al_cambiar BEFORE UPDATE OF entorno, ambito_entorno ON organizaciones
WHEN NOT (
    (NEW.entorno = 'produccion' AND NEW.ambito_entorno = 'produccion')
    OR (NEW.entorno = 'prueba' AND NEW.ambito_entorno IN ('desarrollo', 'pruebas', 'preproduccion', 'formacion', 'simulacion'))
)
BEGIN
    SELECT RAISE(ABORT, 'El ámbito no cuadra con el entorno');
END;
