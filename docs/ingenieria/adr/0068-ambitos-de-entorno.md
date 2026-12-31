# 0068. Ámbitos de entorno y promoción entre instalaciones

- Estado: Aceptada
- Fecha: 2026-12-31

## Contexto

Dentro de una instalación solo había organizaciones de producción y entornos de prueba
([0012](0012-varias-organizaciones-en-una-instalacion.md), [0049](0049-transferencias-a-entornos-de-prueba.md)). No se
podía decir si un entorno era para desarrollar, probar, ensayar antes de producción, formar a la gente o simular. Entre
instalaciones (la de pruebas y la de producción) no estaba escrito cómo se pasa el programa de una a otra.

## Decisión

- **Dos cosas distintas.** `entorno` sigue diciendo lo que importa para la seguridad: producción o no. El nuevo
  `ambito_entorno` dice para qué es: desarrollo, pruebas, preproducción, formación o simulación. Una organización de
  producción es siempre «produccion». La base de datos no deja mezclarlos (disparadores al crear y al cambiar).
- **Todos los ámbitos que no son de producción tienen las mismas barreras**, las que ya tenían los entornos de prueba:
  - sin permisos centrales (catálogos comunes, ajustes de la instalación, derechos de uso), aunque el rol los tenga;
  - no cambian lo común a toda la instalación (repuestos, herramientas, gamas, existencias del catálogo);
  - los datos van de la real al entorno, nunca al revés;
  - no se copian personas, órdenes, medidas, pedidos ni integraciones.
- **Credenciales.** Una credencial técnica de un entorno que no es de producción solo actúa en ese entorno. No puede
  pasar a la organización real ni informar de nada de la instalación.
- **Al crear un entorno** se elige el ámbito (por defecto, pruebas). Lo que se crea dentro de un entorno es del mismo
  ámbito. Los entornos que ya había pasan a «pruebas».
- **Se ve siempre.** El aviso de la parte de arriba y el cambio de organización dicen el ámbito.
- **Promoción del programa entre instalaciones** (en `despliegue.md`). El código es el mismo para todas las
  organizaciones de una instalación, así que el programa se promueve de instalación en instalación:
  1. desarrollo, en local;
  2. pruebas o preproducción: otra instalación, con su base marcada como de pruebas;
  3. producción.
     Se promueve la misma versión, con las migraciones ensayadas ([0065](0065-migraciones-ensayadas.md)) y comprobando la
     versión instalada en cada una ([0064](0064-versiones-y-retirada.md)). Los datos solo bajan de producción a pruebas.

## Consecuencias

- Formación y simulación son entornos con las barreras de prueba. Una organización de práctica por su derecho de uso
  sigue siendo lo que dice el derecho, no un ámbito.
- No hay ámbitos dentro de una organización de producción: un ensayo se hace en un entorno aparte.
- Promover el programa dentro de una misma instalación, a unas organizaciones antes que a otras, no se puede: el código
  es uno. Para eso hacen falta instalaciones distintas.
