# 0162. Fichas de máquina a medias

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Para dar de alta una máquina hacían falta ya el código y la clase. Si faltaba algo, se inventaba o se dejaba para otro día sin apuntar nada. Y se podían dar de alta máquinas sin decir dónde están ni quién responde de ellas.

## Decisión

- Una ficha se puede guardar a medias con solo el nombre o el código. La ve y la termina cualquiera que pueda cambiar máquinas en esa organización.
- A medias no es una máquina. Se guarda aparte, así que no sale en órdenes, planes, inventarios, indicadores ni en la cuota.
- Al darla de alta se comprueba todo y hay que decir dónde está o quién la mantiene. La pantalla lo pide también en un alta directa.
- A un programa que da de alta máquinas sin pasar por una ficha a medias no se le pide más que antes, para no romperlo.
- Un dato restringido no se enseña en la ficha a medias y no se pierde si la guarda quien no lo ve.
- Si dos personas la cambian a la vez, a la segunda se le avisa.

## Consecuencias

- Migración 0321: una tabla vacía.
- Caben 200 por organización. No caducan; se borran a mano.
