# 0127. Avisos que se dejan para más tarde y avisos que no salen en la campana

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

La campana enseñaba los 50 últimos avisos por orden de llegada. Una avería urgente quedaba debajo de diez papeles por leer, y quien no podía atender un aviso en ese momento lo marcaba como leído y se le olvidaba.

## Decisión

- Cada tipo de aviso tiene una urgencia fija: crítica, alta, advertencia o informativa. En la campana salen primero los que no se han leído, de más a menos urgente, y después los últimos que llegaron.
- Un aviso se puede dejar para más tarde, con una fecha (90 días como mucho) y un motivo. Hasta entonces no sale en la campana ni cuenta; después vuelve sin leer.
- Cada persona elige qué tipos no quiere en la campana. Esos avisos se guardan igual y se ven en su lista.
- Las averías urgentes no se pueden dejar para más tarde ni quitar de la campana.
- Leer un aviso no lo resuelve. Se dice «ya está hecho» solo cuando se puede comprobar en su ficha: la orden terminada, el pedido recibido o la no conformidad cerrada. Se mira en el momento, no se guarda: si la orden se vuelve a abrir, el aviso deja de estar hecho.
- Hay una página con todos los avisos propios, con filtros.

## Consecuencias

- Un aviso aplazado no necesita ninguna tarea que lo despierte: al llegar la hora vuelve a cumplir la condición de la campana.
- El aplazamiento es de cada persona. A los demás les sigue saliendo.
- La urgencia es la misma para todas las organizaciones.
