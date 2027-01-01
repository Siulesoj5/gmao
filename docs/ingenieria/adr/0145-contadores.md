# ADR 0145: otros contadores además de las horas

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Cada máquina llevaba solo sus horas de uso ([0028](0028-contador-de-horas.md)). Una furgoneta se revisa por kilómetros, una prensa por golpes y un molde por piezas.

## Decisión

- Una máquina puede llevar los contadores que haga falta, cada uno con su nombre y su unidad. Las horas siguen aparte: de ellas salen la fiabilidad y la vida de las piezas.
- Un contador no va hacia atrás. Si marca menos, hay que decir que le han puesto otro o que ha vuelto a cero: lo que llevaba en total sigue, y lo nuevo cuenta desde lo que marca ahora.
- Solo se corrige la última lectura, diciendo por qué. Las anteriores ya no mandan.
- Un plan por calendario o por horas puede tocar **también** al llegar a una cantidad de un contador, lo que llegue antes. No hay planes solo por contador: el fabricante casi siempre pone los dos límites, y así una máquina que nadie apunta no se queda sin revisar.
- Si la organización pide aprobar los cambios de los planes, el contador no cuenta hasta que lo apruebe otra persona.
- Al cerrar la orden, al saltar una vez o al hacerse con una revisión más grande, el plan vuelve a contar desde lo que lleva el contador.

## Consecuencias

- El día en que llegará se calcula con las últimas lecturas y es una estimación. La previsión de los próximos meses sigue contando solo la fecha y las horas.
- Un contador que usa un plan no se puede retirar. Si el plan pasa a otra máquina, el contador deja de contar y la ficha lo dice.
- Al copiar una organización para pruebas no se copian los contadores.
