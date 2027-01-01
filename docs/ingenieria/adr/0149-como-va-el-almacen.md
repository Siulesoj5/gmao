# ADR 0149: cómo va el almacén, por partes y comparado con antes

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Había análisis por repuesto ([0101](0101-analisis-del-almacen.md)), pero no las cifras del almacén entero: cuántas veces se agota algo, si los pedidos llegan a tiempo o si los recuentos cuadran. Y no se podían ver de una parte.

## Decisión

- Una página con trece cifras. Cada una dice cómo se calcula y con cuántos datos. **Sin datos pone «sin datos», no cero.**
- Se puede ver solo una parte: almacén, de quién es el material, familia, proveedor, críticos o clase. La clase es la de la última clasificación guardada, para que no cambie sola.
- Se compara con **el mismo número de días justo antes**, y los dos periodos acaban en un día completo.
- Un repuesto se agota cuando sus existencias pasan de haber a no haber, y solo cuentan los que tienen mínimo. Un traslado entre almacenes no cuenta.
- La rotación es lo gastado en un año entre la media de lo que había al empezar y al acabar, como en el análisis.
- Los mínimos y los pedidos son de toda la organización. Mirando un solo almacén, esas cifras salen sin datos.

## Consecuencias

- No se guarda nada: se calcula al abrir la página.
- «No se han agotado nunca» no es el nivel de servicio: no cuenta lo que alguien fue a buscar y no había, porque eso no se apunta.
