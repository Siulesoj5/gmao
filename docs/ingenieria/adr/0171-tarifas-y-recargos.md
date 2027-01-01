# 0171. Lo que cuesta la hora, por fechas y con recargo

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Cada persona tenía un solo coste por hora. Una subida de sueldo valía desde que se escribía, también para las horas atrasadas que se apuntaban después. Las horas extra, de noche o en festivo costaban lo mismo que las normales.

## Decisión

- Cada persona lleva lo que cuesta su hora desde cada fecha. Una hora cuesta lo que valía el día en que se trabajó. Se puede dejar escrita una subida futura: cada noche se pone la que empieza.
- El coste se escribe, o se calcula con lo que la persona cuesta al año a la empresa entre las horas que trabaja de verdad.
- Cada empresa pone sus horas con recargo y el tanto por ciento, porque dependen de su convenio. No vienen puestas de fábrica.
- El recargo y la tarifa se copian al apuntar las horas. Cambiarlos después no cambia lo ya gastado.

## Consecuencias

- Lo que había antes vale «desde el principio».
- Quien apunta horas elige si son extra o de noche, pero no ve el recargo ni lo que cobra nadie.
- Si alguien cierra una orden con las horas totales, sin apuntarlas por persona y día, se cuentan como normales.
