# 0010. Los módulos de mantenimiento siguen la UNE-EN 13306:2018

- Estado: Aceptada
- Fecha: 2026-12-19

## Contexto

La aplicación crece con correctivo, preventivo, almacén, proveedores y tablas maestras. Hay que decidir cómo se
reparten los tipos de mantenimiento y qué normas siguen los cálculos. Se usan las ediciones vigentes a diciembre de
2026: UNE-EN 13306:2018 (terminología), ISO 14224:2016 (codificación de fallos), UNE-EN 15341:2019+A1:2022
(indicadores), ISO 17359:2018 (vigilancia de la condición), ISO 13381-1:2015 (pronóstico) e ISO 9001:2015, 8.4
(evaluación de proveedores).

## Decisión

- Cada orden lleva una modalidad de la UNE-EN 13306:2018: correctivo inmediato (7.8) o diferido (7.7); preventivo
  sistemático o predeterminado (7.3), basado en la condición (7.4) o predictivo (7.5). El predictivo es una forma del
  basado en la condición, así que en la pantalla vive dentro de «Preventivo».
- Preventivo basado en la condición: puntos de medida con magnitud (tabla maestra), sentido, umbral de alerta y de
  alarma que fija quien conoce la máquina. Pasar la alarma crea una orden condicional. Con tres medidas o más se
  ajusta una recta por mínimos cuadrados (extrapolación de tendencia, ISO 13381-1:2015) y, si llegará a la alarma
  dentro de la antelación fijada, se crea una orden predictiva.
- Correctivo: al avisar, urgente y alta son inmediato y el resto diferido; el responsable puede cambiarlo. Una avería
  es repetitiva si el mismo elemento de la misma máquina vuelve a fallar en menos de 90 días.
- Almacén: precio medio ponderado (PGC, RD 1514/2007, norma de registro y valoración 10.ª), punto de pedido
  s = d·L + SS con política (s, S) (Silver, Pyke y Thomas, 2017, cap. 6).
- Ubicaciones, almacenes, especialidades, familias, magnitudes, proveedores y la codificación de averías son tablas
  maestras editables por el administrador. Los nombres se comparan sin mayúsculas ni tildes para no duplicar.

## Alternativas

- Predictivo como módulo aparte: no casa con la UNE-EN 13306:2018, que lo define dentro del basado en la condición.
- Umbrales automáticos (por ejemplo, zonas de la ISO 20816 para vibración): dependen del tipo y la potencia de la
  máquina; se deja para más adelante y, de momento, los fija la persona.
- Modelos de pronóstico más complejos (exponenciales, Weibull de la degradación): piden más datos de los que tendrá
  un taller al empezar; la recta es explicable y se puede comprobar a mano.
- FIFO para valorar el almacén: también admitido por el PGC, pero el precio medio es más sencillo de llevar y de
  explicar.

## Consecuencias

Las órdenes y el historial se pueden filtrar y contar por modalidad, y los indicadores separan preventivo de
correctivo como pide la UNE-EN 15341. Los cálculos (precio medio, punto de pedido, tendencia, fecha de alarma,
estadísticas de proveedor) están en `domain/` y tienen pruebas con valores comprobados a mano.
