# 0174. Medidas que no llegan, límites por los dos lados y alarma confirmada

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Un punto que nadie mide seguía saliendo «normal» con su último valor, y solo decía que tocaba medir. Una presión que no debe subir ni bajar necesitaba dos puntos. Y una sola medida mal tomada creaba una orden.

## Decisión

- Cuando pasa el día de medir y otro periodo entero (30 días como mucho), se avisa a quien gestiona el preventivo. Un aviso por máquina, no uno por punto, y solo de las máquinas en servicio.
- Un punto puede tener también alerta y alarma por el otro lado. La tendencia mira el límite hacia el que va.
- Un punto puede pedir entre una y cinco medidas seguidas en alarma para crear la orden. Sin decirlo, basta una, como hasta ahora. Mientras faltan, el punto se ve en alarma y dice cuántas quedan.

## Consecuencias

- Los niveles de alerta y alarma siguen siendo los que recomienda la ISO 17359:2018 (apartado 6.5); los fija el taller o el fabricante, no el programa.
- Con varias medidas para confirmar se tarda más en actuar: lo decide quien define cada punto.
- Después de la orden se empieza de cero, porque solo cuentan las medidas desde que terminó. No hace falta un margen de rearme aparte.
