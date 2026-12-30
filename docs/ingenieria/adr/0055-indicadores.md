# 0055. Un catálogo de indicadores, objetivos de cada organización y meses que se cierran

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

Había cinco indicadores en una pantalla, con los objetivos escritos en el código para todo el mundo. Una avería sin horas de
parada contaba como cero horas y mejoraba el tiempo medio de reparación. Y un informe de hace meses cambiaba si alguien
corregía una orden vieja.

## Decisión

- **Un catálogo en el código** (`indicadores/domain/catalogo.ts`) dice de cada indicador cómo se calcula, qué deja fuera,
  hacia dónde mejora y qué versión de la fórmula es. Todos se miden en `infra/medir.ts`, de una vez.
- **Lo que falta no es cero.** Sin datos, el indicador no se puede calcular; si falta parte, se calcula con lo que hay y se
  dice cuánto falta. El MTTR deja de contar las averías que no dicen cuánto estuvo parada la máquina.
- **Lo que pasa en un periodo y lo que hay un día** se distinguen: las órdenes sin terminar o las no conformidades abiertas
  son las del último día y no se suman de un mes a otro.
- **Los objetivos son de cada organización**, con su motivo y desde qué día valen. Cambiar uno no cambia cómo se juzga lo de
  antes. Se conservan los que traía el programa para las organizaciones que ya existían; las nuevas empiezan sin ninguno.
- **El día 5 se cierra el mes anterior**: se guarda cada valor, sus cifras, la versión de la fórmula y el objetivo. No se
  toca. Si hay que calcularlo otra vez se añade una revisión con su motivo, y la pantalla compara con lo que sale hoy.
- Al cerrar se avisa, una vez por mes, de los que quedan lejos de su objetivo. No se crea ninguna orden.
- Quien no ve los costes no ve sus indicadores, y quien solo ve algunas máquinas no ve los meses cerrados, que son de todas.

## Fuentes

- MTBF, MTTR y disponibilidad: UNE-EN 13306:2018.
- Preventivo sobre el total: del tipo de los de la UNE-EN 15341:2019+A1:2022.
- Mediana y percentil 90: interpolación lineal, tipo 7 de Hyndman y Fan (1996), la de las hojas de cálculo.

## Alternativas descartadas

- **Un editor de fórmulas.** Permite inventar indicadores que no se sostienen, y obliga a validar unidades y dependencias.
  Queda para más adelante si hace falta.
- **Guardar los valores cada día.** Muchos datos para ver casi siempre lo mismo.

## Consecuencias

- La disponibilidad sigue siendo sobre horas de uso, no sobre las horas en que la máquina hacía falta: no hay calendario.
- La lista de órdenes de una fecha pasada usa el estado de hoy: una orden cancelada después no sale como pendiente entonces.
- El MTTR puede subir al actualizar si había averías sin horas de parada. Es el valor correcto.
