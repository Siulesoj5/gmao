# 0177. Día y persona para varias órdenes a la vez

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Repartir las revisiones de una campaña obligaba a arrastrarlas una a una en el plan o a abrir cada orden.

## Decisión

- Es una operación en bloque más (ADR 0041): se simula, se confirma y cada orden se cambia con su ruta de siempre, con sus
  reglas, sus avisos y su historial. Se pone el día, la persona o las dos cosas, y lo que no se dice no cambia.
- La simulación dice de cada orden si se puede y por qué no: ya ha terminado, a la persona le falta una habilitación o la
  semana está acordada y no se ha dicho por qué se cambia.
- También dice a quién se le juntaría más trabajo del que cabe en su jornada. Es un aviso, no lo impide.
- Al hacerlo, la pantalla manda las órdenes de dos en dos. Cada una hace muchas consultas y la base de datos tiene un tope
  en cada petición. Si se corta a medias, las hechas quedan hechas y el resultado dice cuáles son.

## Consecuencias

- En la auditoría queda un apunte de la operación por cada petición, además del de cada orden.
- La lista de órdenes deja elegir varias y lleva a esta pantalla con ellas ya puestas.
