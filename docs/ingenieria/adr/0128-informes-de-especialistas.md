# 0128. Informes de especialistas

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Los puntos de medida sirven para apuntar un valor y ver su tendencia. No había dónde guardar el informe de quien mide vibraciones, hace una termografía o analiza un aceite: lo que vio, en qué condiciones estaba la máquina, qué cree que pasa y qué recomienda. Y no quedaba escrito qué se decidió con él.

## Decisión

- Un informe es de una máquina y de una técnica (ISO 17359:2018). Guarda el método, la carga, la velocidad, el aparato, la empresa y el especialista.
- Lo que se ha visto, lo que se cree que pasa y lo que se espera que pase son tres campos distintos. Lo primero es obligatorio. El pronóstico puede llevar un plazo y una confianza (ISO 13381-1:2015 pide decir ambos).
- Las medidas guardan los límites con los que se compararon. El programa no trae límites de serie: dependen de la máquina y los pone quien sabe.
- Una medida de un punto de la máquina toma su nombre, su unidad y sus límites, y entra en su gráfica. Las demás se comparan con las del informe anterior de la misma máquina y técnica.
- El informe propone y quien planifica decide: una orden nueva, una que ya hay, o nada y por qué. Si dice que hay que actuar, se le avisa.
- La orden nueva lleva el punto de medida que está en alarma, para que la revisión automática no abra otra por lo mismo.
- Un informe mal apuntado se anula con su motivo y sus medidas salen de las gráficas. Desde que se decide ya no se cambia.

## Consecuencias

- Las medidas de un informe no abren órdenes en el momento. La revisión automática de los puntos sí puede hacerlo esa noche si nadie ha decidido.
- No se interpretan espectros ni imágenes: se adjuntan.
- No hay conexión con aparatos que midan solos.
