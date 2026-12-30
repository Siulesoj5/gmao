# 0086. Cada persona tiene su turno, y el plan cuenta con las horas que le quedan de verdad

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

El plan semanal repartía las horas a la semana de cada persona entre cinco días iguales. No sabía si alguien estaba de noche, de vacaciones o
si ese día era festivo, así que daba por libres horas que no había.

## Decisión

- Un **turno** es una semana que se repite, o hasta doce que se turnan. Cada día lleva sus tramos: partido y de noche también. La rotación
  cambia los lunes. Cada turno dice su descanso y si libra cuando cierra el taller ([ADR 0056](0056-calendario-laboral.md)).
- Una persona tiene un turno desde un día. Lo de antes se conserva. No se cambia hacia atrás.
- **Las horas de un día**: manda el cambio de ese día; después, su turno; y si no tiene turno, sus horas a la semana de lunes a viernes, sin
  pasarse de lo que abre el taller en un día especial. Una noche cuenta entera el día en que empieza.
- **Las horas con las que se puede contar** quitan el descanso y los días que no está ([ADR 0057](0057-ausencias-y-suplentes.md)). El plan las compara
  con las órdenes de cada día y dice por qué no hay horas: no está, cerrado o libra. Avisa, pero no impide programar.
- **Guardias**: en el taller o localizable. No suman horas, porque estar localizable no es estar trabajando. No se pisan entre sí ni con una
  ausencia.
- Lo lleva quien planifica. Cada persona ve sus dos próximas semanas en «Mi cuenta» y le llega un aviso si se lo cambian.

## Alternativas descartadas

- **Reglas de convenio** (descanso entre turnos, máximo de noches). Son distintas en cada sitio, y equivocarse aquí sería peor que no decir nada.
- **Un horario por persona escrito día a día.** Habría que rellenarlo cada semana.

## Consecuencias

- Migración 0150: cuatro tablas nuevas. Quien no ponga turnos sigue como estaba, pero el plan ya descuenta festivos y ausencias.
- La cartera en semanas sigue usando las horas a la semana de cada persona: mide el trabajo de meses, no el de unos días.
