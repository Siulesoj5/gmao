# 0088. A quien avisa se le dice por qué no sigue su aviso, y dice si lo arreglado funciona

- Estado: aceptada
- Fecha: 2026-12-31

## Contexto

Un aviso se rechazaba con una frase libre, así que no se podía contar por qué se rechazan. Si no era cosa de mantenimiento, se perdía. Y una
avería se daba por arreglada sin preguntar a quien usa la máquina.

## Decisión

- Rechazar pide un **motivo de una lista** y una explicación. La explicación le llega a quien avisó, como hasta ahora
  ([ADR 0034](0034-hablar-con-quien-avisa.md)).
- Si lo lleva **otra área**, se pone cuál y una persona. Esa persona ve el aviso y pulsa «Me encargo yo». Mientras no lo haga, sale en la
  pantalla de avisos.
- Un aviso rechazado **se puede volver a mirar**: vuelve a estar sin aprobar, con su fecha de siempre.
- Al terminar una reparación se pregunta **«¿Funciona?»** a quienes avisaron. También puede contestar quien planifica, pero no quien la ha
  reparado.
- Si dicen que **sigue mal** antes de validarla, no se puede cerrar sin explicar por qué. Si ya estaba cerrada, se abre un aviso nuevo que
  continúa el anterior y no cuenta como otra avería. Pasados 30 días es una avería nueva.
- Volver a repararla deja sin valor lo que se dijo antes, pero no lo borra.

## Alternativas descartadas

- **No cerrar hasta que conteste quien avisó.** Si no contesta, las órdenes se quedarían abiertas para siempre.
- **Volver a abrir una orden cerrada.** Sus horas, sus costes y su fecha de fin ya se han usado en los indicadores.

## Consecuencias

- Migración 0152: dos tablas nuevas. Los avisos que ya estaban rechazados se quedan como están, sin motivo de la lista.
- Quien use la API para rechazar tiene que mandar `motivo_rechazo`.
