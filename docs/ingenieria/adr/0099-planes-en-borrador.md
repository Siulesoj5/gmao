# 0099. Los planes se preparan y se comparan en borrador, y el reparto se propone sin aplicarlo

- Estado: aceptada
- Fecha: 2026-12-31

## Contexto

Mover una orden en el plan la cambiaba en ese momento y avisaba a la persona. No se podía probar una alternativa, comparar dos ni ver qué se
desplazaba al meter algo urgente. Tampoco se podía dejar un hueco fijo para las averías.

## Decisión

- Un **borrador** es de una semana y guarda solo lo que cambia respecto al plan: a dónde va cada orden y de dónde venía. Puede haber hasta diez a la
  vez, y los ve quien planifica.
- Se **comparan** con el plan de ahora: órdenes y horas puestas, lo que se queda fuera, lo que se pasa de plazo, las jornadas con más horas de las
  que hay y las que se quedan sin hueco.
- Se lleva al plan **todo o nada**. Si otra persona ha movido una de esas órdenes, no se mueve ninguna y se dice cuál. Se vuelve a mirar que cada
  persona pueda trabajar en la máquina. En una semana acordada se pide el motivo. Cada persona recibe un solo aviso.
- El **hueco para urgencias** es un tanto por ciento de cada jornada y lo pone cada organización. Al principio es 0, así que nada cambia. Llenarlo
  a mano está permitido y se avisa.
- El **reparto propuesto** crea un borrador, nunca cambia el plan. Coge las órdenes por prioridad, plazo, criticidad y antigüedad y pone cada una en
  el primer día en que cabe. Solo las urgentes ocupan el hueco. Se puede pedir que mueva lo que ya tiene día para hacer sitio a lo urgente: lo que
  no es urgente intenta quedarse donde estaba. No toca lo empezado ni lo que es de una parada. Lo que no entra sale en una lista con el porqué.

## Alternativas descartadas

- **Buscar el mejor plan posible.** Es un problema de optimización que tarda, da resultados difíciles de explicar y necesita datos que un taller no
  suele tener. Una regla sencilla se entiende y se corrige.
- **Aplicar el reparto directamente.** El programa no sabe todo lo que sabe quien planifica.
- **Llevar al plan lo que se pueda.** Dejaría una mezcla que nadie ha revisado.

## Consecuencias

- Migración 0163: dos tablas nuevas. Los datos que ya hay no cambian.
- Las órdenes que dependen de otras se siguen moviendo desde su parada ([ADR 0090](0090-paradas-programadas.md)).
- No se compara el coste: hacen falta tarifas por persona que no todas las organizaciones ponen.
