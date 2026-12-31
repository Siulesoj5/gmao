# 0096. El programa avisa de los descansos cortos y del exceso de horas, y no los impide

- Estado: aceptada
- Fecha: 2026-12-31

## Contexto

Con los turnos, los cambios de un día y las guardias es fácil que alguien salga a las 22:00 y entre a las 6:00 sin que nadie lo vea. De una
guardia se sabía quién la tenía, pero no si se le había llamado.

## Decisión

- Se miran cuatro cosas: horas entre el final de una jornada y el principio de la siguiente, horas al día, horas a la semana y descanso seguido
  de cada semana. De partida valen las del Estatuto de los Trabajadores (Real Decreto Legislativo 2/2015): 12, 9, 40 y 36 horas (artículos 34.1,
  34.3 y 37.1). Cada organización pone las de su convenio y dice de dónde salen.
- Se mira la semana en curso y las tres siguientes. **Avisa y no impide**: las 40 horas son de media en el año, y el convenio y el Real Decreto
  1561/1995 admiten excepciones que el programa no conoce.
- Una **llamada de guardia** es el rato que se ha trabajado de verdad. Suma horas y corta el descanso. La apunta quien estaba de guardia o quien
  planifica. Estar localizable, sin que llamen, no cuenta como trabajo aquí.
- Un turno partido no es falta de descanso: se cuenta entre una jornada y la siguiente.

## Alternativas descartadas

- **No dejar poner un turno que no cumple.** Obligaría a mentir en las horas cuando hay una urgencia, y entonces no se vería.
- **Calcular la media anual de horas.** Faltan los datos de antes de usar el programa, y daría un número falso.
- **Que sirva de registro de jornada.** El registro del artículo 34.9 necesita la hora real de entrada y de salida de cada día.

## Consecuencias

- Migración 0160: dos tablas nuevas. Los datos que ya hay no cambian.
- De quien no tiene turno solo se miran las horas al día y a la semana, porque no se sabe a qué hora entra.
