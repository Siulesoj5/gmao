# ADR 0140: cerrar una orden con algo pendiente

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Una orden solo se podía dar por buena del todo o devolver. Si faltaba un detalle, como pintar la protección o cambiar una etiqueta, o se dejaba abierta semanas o se cerraba y el detalle se olvidaba en un comentario.

## Decisión

- Al validar una orden se puede decir qué queda. Cada cosa lleva siempre quién se encarga y para cuándo. Hasta diez.
- No se puede si la orden tiene peligro declarado, permiso de trabajo o es una inspección obligatoria: ahí, o está bien o se devuelve.
- La orden queda cerrada. Lo que pase después con lo pendiente se añade a la orden como aclaración, igual que cualquier otra cosa posterior al cierre, así que no rompe la huella de lo que se cerró.
- Dice que está hecho quien se encarga o quien planifica, y tiene que decir qué se ha hecho. Cambiar de persona o de fecha lo hace quien planifica, con un motivo.
- Si se pasa la fecha se avisa a las dos partes, una vez por cada fecha.
- Quien se encarga puede abrir esa orden aunque no vea las demás.

## Consecuencias

- Un trabajo grande que queda a medias no va por aquí: para eso está dejar lo que falta para otra orden.
- Los indicadores cuentan la orden como cerrada.
