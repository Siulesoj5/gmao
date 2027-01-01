# 0178. Una orden no se cierra sin decir qué se hace con lo que salió mal

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Un paso marcado «mal» en una revisión quedaba escrito en la orden y nada más. Si nadie se acordaba de abrir la reparación,
el fallo seguía ahí hasta la siguiente revisión o hasta la avería.

## Decisión

- De cada paso que sale mal se dice una de tres cosas: se ha arreglado en el momento, sale otra orden o se deja así,
  explicando por qué.
- Lo dice quien trabaja en la orden o quien planifica, desde que empieza el trabajo hasta que se cierra. Terminar el trabajo
  no lo pide; cerrarlo, sí.
- La otra orden es una avería de la misma máquina con lo que se vio. Si la pide quien planifica, nace aprobada; si no, es un
  aviso. Las dos quedan enlazadas.
- Si el paso se corrige y deja de estar mal, lo decidido se quita, salvo que ya haya salido una orden.

## Consecuencias

- Las órdenes que ya están terminadas y sin cerrar, con algo mal, piden también la decisión al cerrarse.
- La decisión entra en el expediente. Las órdenes ya cerradas siguen coincidiendo con su sello.
