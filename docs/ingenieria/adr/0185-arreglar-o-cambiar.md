# 0185. Lo que cuesta cada máquina, y arreglarla o cambiarla

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Los costes se veían por año y por máquina, pero no si una máquina cuesta mucho para lo que trabaja o para lo que vale, ni si sale mejor arreglarla otra vez o comprar otra.

## Decisión

- De cada máquina se suma lo de los últimos 1, 3 o 5 años: averías, preventivo, mejoras y gastos sin orden. Lo aceptado como inversión va aparte y lo recuperado no se resta. Las órdenes repartidas cuentan por su parte.
- Se divide entre las horas de uso y las piezas hechas, si están apuntadas. El coste de un año sobre el valor de reposición es el indicador económico de la UNE-EN 15341:2019+A1:2022 que compara máquinas de distinto precio. Una máquina más nueva que el periodo cuenta los años que lleva.
- Seguir o cambiar se compara por coste anual equivalente (Blank y Tarquin, «Engineering Economy», 8.ª ed., caps. 6 y 11), que vale aunque las dos opciones duren distinto. Lo que darían hoy por la vieja cuenta como coste de quedársela.
- Todo en euros de hoy, con interés real. Nunca se mezclan con euros de otros años.
- Con menos de un 5 % de diferencia se dice que sale parecido. Se enseña con qué coste anual daría igual y qué números, un 20 % arriba o abajo, cambiarían el resultado.
- Los supuestos se guardan. Decide una persona, con su porqué, y puede no ser lo más barato. Una vez decidida no se cambia: se hace otra.

## Consecuencias

- No cuenta lo que se deja de ganar con las paradas: está en «Coste de las paradas», y se puede sumar a mano al mantenimiento de la vieja.
- No se tienen en cuenta los impuestos ni la amortización contable.
- Las horas y las piezas que no se apuntan hacen parecer más cara cada hora.
