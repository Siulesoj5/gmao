# 0101. El análisis del almacén se calcula al mirarlo, y solo se guarda lo que se decide guardar

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

El almacén decía qué pedir, pero no en qué se va el dinero, qué lleva años sin usarse ni qué se hizo con ello.

## Decisión

- **Clases ABC por lo gastado** en el periodo elegido, al precio de cada salida y restando las devoluciones. Los cortes son 80 % y 95 % y se pueden probar otros sin guardar nada. La clase la da el acumulado **antes** de cada repuesto, para que el que más gasta sea siempre A.
- **Rotación:** lo gastado en un año entre la media de lo que había al empezar y ahora. La del almacén entero se hace en euros.
- **Qué mirar:** no se usa (sin salidas en el periodo, sin contar críticos ni recién comprados), hay de más (por encima del máximo o, sin máximo, para más de dos años), se va a acabar (dura menos que el plazo de entrega y no hay pedido) y caduca en 90 días.
- El material de terceros no cuenta. El de consigna cuenta en lo gastado, pero no en el valor.
- **Una clasificación guardada no cambia.** Se puede corregir una clase a mano con su motivo, y la calculada se sigue viendo.
- **Lo que sobra se decide y queda apuntado** con su causa, lo que había y lo que valía ese día. No mueve existencias ni da de baja nada.

## Alternativas descartadas

- **Calcularlo cada noche.** Es una consulta por movimiento de la organización y se mira pocas veces.
- **Media de existencias día a día.** Más exacta, pero hay que recorrer todo el historial; con dos puntos basta para comparar.

## Consecuencias

- La migración 0164 añade tres tablas.
- La rotación de un repuesto con una compra grande a mitad de periodo es aproximada.
