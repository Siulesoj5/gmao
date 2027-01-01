# 0119. Propuestas del preventivo y urgencias apuntadas después

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Las órdenes del preventivo se creaban solas cada hora. Con una fecha mal puesta en muchas máquinas, el taller se llenaba de trabajo que nadie había mirado. Y al revés: una avería que no podía esperar se atendía sin orden, y luego se apuntaba como si acabara de pasar, con los tiempos mal.

## Decisión

### Propuestas

- Cada plan dice si su orden se manda sola o se propone. Si no dice nada, vale el ajuste `preventivo_solo` de la organización. En una organización nueva se proponen; las que ya usaban el programa siguen mandándolas solas.
- Cómo salen las órdenes es parte de la versión del plan: si los cambios los aprueba otra persona, este también.
- Aunque se manden solas, a partir de `preventivo_tope` en un día las demás se proponen.
- Las inspecciones obligatorias se mandan siempre, y «Generar la orden ahora» también, porque la pide una persona.
- Una propuesta es una orden preventiva en el estado «aviso». Se aprueba, se rechaza y se deshace como un aviso, y no ocupa sitio en la planificación. `orden_propuestas` guarda por qué esperaba y qué se decidió.
- Para no aceptarla hay que decir por qué y cuándo se vuelve a proponer. El plan queda aplazado a ese día. No cuenta como hecho.
- Aceptarla no autoriza compras, gasto ni empezar sin la seguridad que pide la máquina.

### Urgencias ya atendidas

- Quien ejecuta órdenes puede apuntar después una avería que no podía esperar, hasta 30 días más tarde. Dice por qué, qué hizo para que no hubiera peligro y cuándo fue.
- La orden nace empezada y con la fecha de la avería, y acaba cuando se acabó de verdad. De ahí salen los tiempos y la fiabilidad. Cuándo se apuntó se guarda aparte, en `orden_urgencias`.
- Si no se consignó la máquina, o a la persona le faltaba una habilitación, se apunta igual y sale destacado para quien la revisa. Impedir apuntarlo solo lo escondería.
- No se cierra sin que la revise otra persona que pueda planificar. Si en la organización no hay otra, la revisa ella misma.

## Consecuencias

- El programa no da permiso para intervenir ni dice que se hiciera de forma segura: guarda lo que dice quien estuvo.
- Con las órdenes propuestas, si nadie las mira no se hace el mantenimiento. Por eso se avisa a quien planifica y salen arriba en los planes y en «Mi resumen».
