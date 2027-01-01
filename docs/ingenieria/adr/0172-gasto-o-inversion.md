# 0172. Gasto del año o inversión

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Un trabajo que alarga la vida de una máquina, como cambiarle el control, puede contarse como inversión y repartirse en varios años. Mezclado con las reparaciones, hace parecer que el mantenimiento se ha disparado.

## Decisión

- Quien planifica puede proponer que una orden cuente como inversión, diciendo por qué. Lo acepta o no quien lleva los costes. Mientras no lo acepta, es un gasto.
- Un gasto sin orden se marca al apuntarlo, porque ya lo hace quien lleva los costes.
- Los costes dicen qué parte de lo gastado es inversión. La previsión de fin de año no la repite, porque se hace una vez, y no sale hasta acabar enero: con pocos días, un solo gasto daba un disparate.

## Consecuencias

- El programa no decide nada solo ni calcula amortizaciones: depende de las normas contables de cada empresa.
- La inversión sigue dentro de lo gastado y del presupuesto, para que los totales de antes no cambien.
