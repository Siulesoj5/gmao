# 0109. Lo que costarán los planes se calcula, y lo que no se sabe se dice

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

La previsión decía cuántas horas y qué repuestos pedirán los planes, pero no cuánto dinero. Tampoco se podía ver qué pasaría con otra frecuencia sin cambiar los planes, ni si lo que dice una gama se parece a lo que se tarda y se gasta.

## Decisión

- Cada vez cuesta lo mismo que costaría su orden, por partidas: horas de la gama por la tarifa, repuestos de la gama por su precio medio y lo que cobra el proveedor. La tarifa es la media de los técnicos de esa especialidad o, si no hay ninguno, la de todos.
- **Un dato que falta no vale cero.** Se dice qué falta y cuántos planes están así, porque el total se queda corto.
- Un plan puede tener proveedor y lo que cobra cada vez. Entonces sus horas no cargan al equipo, tampoco en la previsión de trabajo.
- El año se separa en lo gastado, lo que está en órdenes sin terminar y lo que queda por venir. Una vez que ya tiene orden no se cuenta también como futura.
- **Probar no guarda nada.** Se calcula con otra frecuencia u otras horas de equipo y se enseña al lado de lo actual. Si se baja un plan que pide una ley, una norma o un contrato, se avisa.
- Lo real se compara con lo que dice **ahora** la gama, porque sirve para corregirla. Se propone revisarla si se separa un 20 % o más en al menos tres veces.

## Alternativas descartadas

- **Guardar cada prueba.** Se repite en un momento y guardada se queda vieja enseguida.
- **Repartir las cuotas de los contratos entre los planes.** Ya salen en los costes, y aquí se contarían dos veces.

## Consecuencias

- La migración 0172 añade una columna vacía a los planes.
- El 20 % y las tres veces son un criterio nuestro, no de una norma.
- Lo que cobra el proveedor solo lo ve quien ve los costes.
