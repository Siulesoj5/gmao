# 0213. Dinero para imprevistos y lo que pasa al año siguiente

- Estado: aceptada
- Fecha: 2027-01-02

## Contexto

Todo el presupuesto contaba como libre desde el primer día, así que no había forma de guardar una parte para una avería gorda. Al cambiar de año, lo encargado y sin pagar se cargaba al presupuesto nuevo sin que nadie lo decidiera.

## Decisión

- De un presupuesto con total del año se guarda una parte para imprevistos, con su motivo. Está dentro del total, no se suma a él, y se resta de lo que queda libre, también al mirar si un encargo cabe.
- Para gastarla hay que soltarla. La suelta quien lleva los presupuestos; quien planifica los trabajos la pide. Se puede exigir que lo haga otra persona.
- Al soltarla para una máquina sube el presupuesto de esa máquina, con su cambio apuntado si ya estaba aprobado. El total del año no cambia.
- Cuando un año acaba, lo que sobró se puede pasar al siguiente una sola vez. Por defecto, solo hasta lo que ya estaba encargado a un proveedor sin terminar. Un ajuste de la empresa deja pasar todo lo que sobra.
- Pasarlo baja un presupuesto y sube el otro, y guarda lo que sobraba y lo encargado ese día. Lo decide una persona: nada pasa solo.

## Consecuencias

- Solo funciona si hay un presupuesto total del año, no solo los de cada máquina.
- Lo que llega tarde de un año ya pasado puede hacer que ese año acabe por encima de su presupuesto.
