# 0070. Lo que dice un plan se cambia por versiones, y puede hacer falta que otra persona lo apruebe

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

Al cambiar un plan se perdía cómo era antes. Cualquiera que gestionara el preventivo podía pasar un engrase de uno a
doce meses sin que nadie más lo viera.

## Decisión

- Lo que **dice** el plan (qué se hace, cada cuánto y por qué) cambia por versiones. Se guarda cada una entera, con quién
  la pidió, por qué y desde cuándo vale.
- Cuándo se hizo por última vez, el proveedor y si está parado no son parte de la versión: cambian en el momento.
- Cada organización decide si los cambios **los aprueba otra persona**. Viene apagado, y se hereda como los demás ajustes.
- Mientras se aprueba vale lo de antes. Un plan nuevo espera parado, con la versión 0, y no crea órdenes.
- No aprueba quien lo pide. Rechazar pide decir por qué. Un plan no tiene dos cambios esperando a la vez.
- Un cambio puede valer desde otro día: empieza al llegar, antes de crear las órdenes de ese día.
- Cada orden guarda la versión con la que se creó. Las abiertas no cambian.
- Las plantillas de un modelo ([0059](0059-plantillas-de-plan.md)) pasan por lo mismo.

## Alternativas descartadas

- **Un permiso aparte para aprobar.** En un taller pequeño no habría a quién dárselo. Basta con que sean dos personas que
  gestionan el preventivo.

## Consecuencias

- De los planes que ya había se guarda cómo eran la primera vez que cambian. No se inventa lo anterior.
- Los pasos y los repuestos son de la gama, que no tiene versiones.
