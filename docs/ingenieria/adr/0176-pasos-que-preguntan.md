# 0176. Los pasos de una gama preguntan algo más que «bien o mal»

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Un paso de una gama solo se podía marcar (bien, mal, no aplica) o medir. Lo demás acababa en el comentario de la orden o no
se apuntaba, y todas las órdenes enseñaban todos los pasos, aunque algunos solo tuvieran sentido si otro salía mal.

## Decisión

- Un paso puede ser también de elegir de una lista, de escribir o de poner una fecha. En las listas, cada opción dice si
  elegirla es que algo está mal, y de ahí sale el resultado.
- Cada paso puede llevar apartado, ayuda, pedir una foto y poderse dejar sin hacer.
- Un paso puede salir solo si en otro anterior ha salido algo concreto. Depender solo de los anteriores evita los círculos
  sin tener que buscarlos. No hay fórmulas ni código.
- La orden copia los pasos enteros al crearse. Cambiar la gama no cambia las órdenes que ya están.
- No se termina sin los pasos obligatorios que tocan ni sin su foto. Los que no han tocado quedan como «no aplica», y lo que
  se hubiera contestado en ellos antes de cambiar de idea se quita al terminar.
- La cuenta de qué pasos tocan está en el servidor, que es quien decide, y en la pantalla, para enseñarlos y para probar la
  gama sin guardar nada.

## Consecuencias

- La respuesta entra en el expediente de la orden. Como los sellos no cuentan lo añadido después mientras está vacío, las
  órdenes ya cerradas siguen coincidiendo con el suyo.
- La foto de un paso es un archivo más de la orden, con el paso apuntado.
