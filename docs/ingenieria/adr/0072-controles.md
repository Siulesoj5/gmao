# 0072. Lo que se mide se compara solo, y lo que no sale bien lo decide una persona

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

Una orden se terminaba sin que constara si la pieza había quedado en medida, y lo que llegaba de un pedido se aceptaba o no sin
decir qué se había mirado.

## Decisión

- Un **plan de control** dice qué se comprueba, qué se acepta y cuántas piezas se miran. Sirve para los trabajos (de una máquina,
  de un tipo de máquina o de todas) o para lo que llega (un artículo o cualquiera por revisar). Se cambia por versiones, como los
  planes de mantenimiento ([ADR 0070](0070-versiones-de-plan.md)), y cada control sigue con la versión con la que empezó.
- Si es **obligatorio**, la orden no se termina y el material no entra hasta que haya un control decidido que lo permita.
- El programa compara cada medida con sus límites **sin redondear**. Se elige si el valor justo del límite vale. Lo que no se ha
  medido queda pendiente o «sin medir» con su motivo: nunca cuenta como cero ni como bueno.
- Se puede pedir que la medida esté dentro **contando la incertidumbre**, con la banda de guarda de la **JCGM 106:2012, apartado
  8.3**. Si el límite cae dentro de la incertidumbre, sale «no está claro», y si no se apunta la incertidumbre, también.
- Las piezas que se miran se eligen **al azar con una semilla guardada**, así que se puede repetir la elección y comprobarla.
- Corregir una medida pide el motivo y guarda la anterior.
- Si sale bien, se acepta solo, salvo que el plan pida que lo dé por bueno otra persona. Si no, quien planifica acepta una parte,
  lo acepta así o lo rechaza, siempre con su motivo. Puede abrir la no conformidad en el mismo paso.
- Para volver a medir después de decidir hace falta alguien que planifique y un motivo. El control anterior se conserva.

## Alternativas descartadas

- **Traer las tablas de una norma de muestreo** (ISO 2859-1). Tienen derechos de autor. Cada taller copia los números de su
  ejemplar.
- **Aceptar una parte según las malas encontradas.** Mirar 20 de 100 no dice cuántas de las otras 80 valen: la cantidad la pone
  quien decide.
- **Que el control termine la orden o meta el material.** Eso sigue siendo de la orden y del almacén. El control solo lo permite
  o no.

## Consecuencias

- Un plan obligatorio para todas las máquinas afecta también a las órdenes que ya están abiertas.
- No hay muestreo doble, curvas de operación ni carga desde un archivo.
