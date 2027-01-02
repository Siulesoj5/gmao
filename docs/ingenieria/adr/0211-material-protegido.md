# 0211. Material protegido

- Estado: aceptada
- Fecha: 2027-01-02

## Contexto

De un repuesto se podía decir cuánto conviene tener, y se avisaba al bajar de ahí, pero nada impedía gastarlo ni reservarlo para otra cosa.

## Decisión

- Quien lleva el almacén protege una cantidad de un repuesto en su organización, con el motivo. Es un límite sobre lo que hay, no más material: nunca se suma a las existencias.
- Lo que pase de esa cantidad sale como siempre. Para tocar lo protegido, al sacarlo para una orden, una persona o un maletín, o al reservarlo, hace falta un permiso con cantidad, fecha de fin, motivo y, si es para una, la orden.
- El permiso lo da quien lleva el almacén. Los demás lo piden. Se puede exigir que lo dé otra persona, que no sea quien lo pide ni quien lo saca.
- Reservar no gasta el permiso, así que se vuelve a mirar al sacarlo. El movimiento guarda con cuál salió y cuánto era de lo protegido. Lo devuelto de una orden vuelve a contar.
- Cada vez que se toca lo protegido se avisa a quien lleva el almacén.
- Se ve aparte lo libre, lo que pide permiso y lo reservado, y se avisa de los límites de la ficha que no casan entre sí.
- No se reserva lo que es de otra empresa si su dueño no deja gastarlo. Ese material no cuenta para lo protegido.

## Consecuencias

- No se protege nada solo: el stock crítico y el de seguridad siguen siendo avisos.
- Los repuestos que una orden reserva por su procedimiento se reservan sin mirar lo protegido, y el permiso se pide al sacarlos.
- Los ajustes, los recuentos y los traslados no piden permiso, porque no gastan. Pasar lo protegido a otra empresa no se deja.
