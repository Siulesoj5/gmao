# 0009. El cierre de una orden lo valida una segunda persona

- Estado: Aceptada
- Fecha: 2026-12-14

## Contexto

Las averías cerradas son los datos con los que se calculan el MTBF, el Pareto y, más adelante, los modelos de
fiabilidad y la base de datos global. Un cierre mal clasificado (o sin clasificar) estropea esos cálculos.

## Decisión

- Al terminar una orden correctiva, el técnico rellena un parte obligatorio: trabajo, horas de trabajo y de parada, y
  la clasificación del fallo con la taxonomía (elemento, modo, mecanismo, causa y detección). El elemento tiene que ser
  de la clase de equipo de la máquina, y la pantalla propone el mecanismo esperado del elemento.
- La orden queda «terminada». El responsable la revisa y la cierra («cerrada») o la devuelve al técnico.
- Solo cuentan como fallos las correctivas terminadas o cerradas.

## Alternativas

- Que el técnico la cierre directamente: más rápido, pero nadie revisa la clasificación.
- Clasificación opcional: la mayoría de los partes quedarían sin clasificar.

## Consecuencias

Un paso más para el responsable, a cambio de datos de fallos revisados por dos personas. Cada cambio de estado queda en
el historial de la orden.
