# 0091. La semana se acuerda, y lo acordado no cambia al mover órdenes

- Estado: aceptada
- Fecha: 2026-12-31

## Contexto

El plan semanal se podía cambiar en cualquier momento sin dejar rastro. No se sabía si se hacía lo previsto, por qué se movían las
órdenes ni qué impedía hacer algunas.

## Decisión

- Quien planifica **acuerda la semana**: se guarda qué órdenes, qué día, quién y cuántas horas. Todas necesitan persona y horas.
- Una semana acordada se puede cambiar, pero **mover una orden pide un motivo** de una lista que cada taller amplía. Avisa a quien la
  tiene. Todos los cambios de día o de persona hechos al planificar quedan apuntados, haya motivo o no.
- El **cumplimiento** son las órdenes acordadas que se terminan dentro de su semana entre todas las acordadas (Palmer, 2019). Vale el
  último acuerdo de antes de empezar la semana o, si no hay, el primero. Las canceladas cuentan como no hechas.
- Las **horas en averías urgentes** (prioridad 1) salen de los partes de esa semana, entre todas las horas apuntadas.
- El plan dice **qué le falta** a cada orden: persona, horas, permiso, gasto, material reservado que no hay, o algo que ha apuntado
  alguien, con quién lo mueve y para cuándo.
- Antes de mover una orden se dice si se pasa de plazo, si es de una parada o si a esa persona no le cabe.

## Alternativas descartadas

- **Impedir los cambios de una semana acordada.** Las averías obligan a moverla. Interesa saber por qué, no prohibirlo.
- **No dejar acordar si falta material.** Muchas veces llega antes de ese día. Se avisa.
- **Quitar las canceladas de la cuenta.** Cancelar mejoraría el resultado.

## Consecuencias

- Migración 0155: cinco tablas nuevas.
- Crear una orden con día en una semana acordada no pide motivo: no cuenta en lo acordado.
- No mueve nada solo ni propone otros días.
