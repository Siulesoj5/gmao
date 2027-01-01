# 0124. Coste de las paradas

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

El programa sabía cuántas horas había estado parada cada máquina y cuánto había costado repararla, pero no lo que se dejó de ganar mientras tanto. Sumar sin más las horas de todas las órdenes cuenta dos veces las que coinciden.

## Decisión

- De una máquina se apunta lo que se pierde en una hora de parada: una cifra, o lo que se gana con cada unidad por las unidades que hace en una hora. Lleva el día desde el que vale y de dónde sale.
- Solo se usa si está aprobada. Si la organización pide que valide otra persona, no la aprueba quien la puso. Una aprobada no se cambia ni se borra: se pone otra.
- Coste = horas perdidas × euros por hora. Horas perdidas = horas de parada − horas que ya contaba otra parada a la vez − horas cuya producción se recuperó después.
- Si coinciden la parada de una línea y la de una máquina que va dentro, se cuenta la de la línea.
- Una máquina sin tarifa usa la de aquella en la que va montada. Si ninguna tiene, sus horas salen aparte, sin valorar: no cuestan cero, no se sabe.
- Es una estimación. No se suma al gasto ni se compara con el presupuesto.

## Consecuencias

- Una avería cuenta desde que se detectó, o desde que se avisó si no se sabe. Los demás trabajos, desde que se empezaron. Si las horas de parada no fueron seguidas, las coincidencias son aproximadas.
- Las paradas salen en el año en que se terminó la orden, como los costes.
- Poner una tarifa desde un día pasado cambia la estimación de las paradas desde ese día.
