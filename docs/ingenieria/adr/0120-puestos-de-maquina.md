# 0120. Puestos de máquina

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

El programa solo conocía la máquina y dónde está. Si una bomba se cambiaba por otra, no se sabía qué había pasado en ese sitio, y los planes que son del sitio y no de la bomba había que volver a hacerlos.

## Decisión

- Un puesto es el sitio que una máquina ocupa en la producción. Es distinto de la ubicación, que dice dónde está, y de la máquina.
- Un puesto tiene como mucho una máquina, y una máquina está como mucho en un puesto. Donde hagan falta varias, se ponen varios puestos. Lo aseguran dos índices únicos.
- Cada cambio guarda cuándo fue, por qué y quién lo apunta. Se puede apuntar después, pero sin solaparse con otra máquina.
- Las averías y las órdenes son de la máquina a la que le pasaron y no se mueven. El puesto enseña las de cada máquina mientras estuvo en él.
- Un plan va con su máquina, como hasta ahora, o se queda en el puesto. Si se queda, al cambiar la máquina pasa a la nueva con su vencimiento, pero no crea órdenes hasta que alguien dice si vale para ella:
  - Vale y sigue: las horas que llevaba en la anterior cuentan en la nueva.
  - Vale y empieza a contar hoy, explicando por qué.
  - No vale: el plan se para, explicando por qué.
- Si vuelve la misma máquina no hay nada que revisar. Con el puesto vacío, sus planes esperan.
- Una orden sin cerrar de un plan del puesto impide cambiar la máquina: la orden es de la que había.
- No se da de baja una máquina que está en un puesto sin sacarla antes.

## Consecuencias

- Los puntos de medida, las horas y las piezas son de la máquina y se van con ella.
- Un plan que espera revisión sigue saliendo como vencido si ya tocaba: no se esconde.
- La copia a la organización de prueba no lleva los puestos.
