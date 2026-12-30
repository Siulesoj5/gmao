# 0056. El horario del taller lo pone cada organización, y los plazos pueden contar solo ese horario

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

Los plazos de las averías contaban las horas seguidas ([0036](0036-prioridad-y-plazos.md)). Un aviso normal del viernes por
la tarde vencía en sábado, con el taller cerrado, y salía como incumplido.

## Decisión

- Cada organización pone su **semana**, con varios tramos al día y turnos de noche, y sus **días especiales**: festivos,
  vacaciones o días con otro horario. Las de debajo lo heredan mientras no pongan el suyo. El programa no trae ninguno.
- Para cada prioridad se elige si sus plazos cuentan **seguidos o solo el horario del taller**. Lo urgente puede seguir
  contando de noche. Lo que ya había sigue igual.
- Se tiene en cuenta el cambio de hora de la península o de Canarias. Lo guardado sigue en UTC.
- El vencimiento se calcula al avisar y se guarda con la versión del horario. Cambiar el horario no mueve los plazos que ya
  estaban puestos; si cambia la prioridad, se calculan otra vez con el horario de ese momento.
- Si dos días especiales se pisan, vale el que dura menos.

## Alternativas descartadas

- **Traer los festivos puestos.** Cambian cada año y en cada localidad, y uno equivocado daría plazos falsos.
- **Calcularlo en la base de datos.** SQLite no conoce los cambios de hora ni los festivos.

## Consecuencias

- El aviso de que un plazo se acaba sale cuando queda la cuarta parte del tiempo de reloj, así que puede llegar de noche.
- Los planes de mantenimiento, los proveedores y la disponibilidad todavía no usan el horario.
