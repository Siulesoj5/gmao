# 0053. Una no conformidad no se cierra hasta comprobar que lo que se hizo ha funcionado

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

Había análisis de causa raíz y acciones de mejora, pero no un sitio donde apuntar lo que no sale como debe: una reparación mal
hecha, material defectuoso o una medida fuera de lo pedido. Tampoco se comprobaba si una acción había servido.

## Decisión

- La no conformidad es un registro propio. Puede venir de una orden, una máquina o un proveedor, pero no necesita ninguno.
- La **apunta** cualquiera que vea las órdenes, con lo que ha pasado y lo que se incumple. Lo demás lo decide quien planifica.
- Sigue los pasos de la **ISO 9001:2015, apartado 10.2**: reaccionar, decidir si hay que quitar la causa, hacerlo y comprobar
  si ha funcionado. La ficha dice qué falta para cerrarla y el servidor no deja cerrarla antes.
- Las acciones y los análisis son **los que ya había**, enlazados. En una acción de una no conformidad, cómo se sabrá si ha
  funcionado se escribe al encargarla, y lo comprueba alguien que no sea quien la ha hecho.
- Alargar el plazo de una acción pide el motivo y conserva la primera fecha.
- No se borran. Una repetida se une a la que sigue y le pasa sus acciones; una cerrada se puede volver a abrir con su motivo.

## Alternativas descartadas

- **Convertirla en un tipo de orden.** Una orden se acaba al reparar; aquí lo importante viene después.
- **Pedir siempre análisis de causa.** En lo pequeño solo daría papeleo. Se puede decir que no hace falta, con el motivo.

## Consecuencias

- Quien trabaja solo no puede comprobar sus propias acciones: necesita a otra persona que planifique.
- Una acción que no ha funcionado se queda a la vista, y para cerrar hace falta otra que sí funcione.
