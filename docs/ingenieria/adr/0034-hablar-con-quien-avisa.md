# 0034. Se habla con quien avisa, y un aviso repetido se une al que ya estaba

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

Quien avisaba de una avería no volvía a saber de ella, y si faltaba un dato había que buscar a la persona. Dos avisos de lo
mismo se convertían en dos órdenes, o se rechazaba uno sin decir por qué.

## Decisión

- Cada orden tiene mensajes. Los que son para quien avisó le llegan como aviso. Las **notas internas** son solo de quien
  lleva la orden o las ve todas.
- Mientras el aviso está sin aprobar se le puede **preguntar**. Queda esperando respuesta, sin cambiar de estado ni de fecha.
- Un aviso repetido se **une** a la avería abierta de la misma máquina. Se cancela, pero conserva su texto, sus fotos y su
  autor. La que sigue se queda con la prioridad más alta y con la máquina parada si alguna lo decía. Si a la unida se le
  habían unido otras, pasan todas a la que sigue, así que no hay cadenas.
- Rechazar un aviso pide un motivo, que se le dice a quien avisó. Al validar la reparación se avisa a todos los que avisaron.
- Quien avisa dice cómo ve la máquina y, si lo sabe, desde qué día pasa. Si no lo sabe, queda vacío.

## Alternativas descartadas

- **Un estado más para «pendiente de información».** Cambiaría todas las listas, y el aviso sigue igual de sin aprobar.
- **Unir solos los avisos parecidos.** Dos averías distintas pueden describirse igual. El programa enseña las abiertas y
  decide una persona.

## Consecuencias

- Deshacer la unión, durante los dos minutos de siempre, devuelve el aviso. La prioridad que ganó la otra se queda.
