# 0121. Varias órdenes para una avería

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Un aviso repetido ya se une a la avería que sigue ([ADR 0034](0034-hablar-con-quien-avisa.md)), así que una orden puede atender varios avisos. Lo contrario no se podía: una avería que pide averiguar qué pasa, un arreglo provisional, la reparación y una comprobación tenía que ir en una sola orden, o en varias que no sabían unas de otras.

## Decisión

- A una avería abierta se le añaden otras órdenes, nuevas o que ya existen, diciendo para qué es cada una. Una orden puede servir a varias averías.
- Cada unión dice si la otra orden hay que cerrarla antes. Mientras no esté cerrada, la avería no se cierra. Terminada no basta: falta validarla.
- Si se cancela una orden que hacía falta, se avisa a quien planifica y, para cerrar la avería, hay que explicarlo.
- Cuando se cierra la última que faltaba se avisa a quien planifica. La avería no se cierra sola.
- Una avería no se cancela ni se rechaza con órdenes suyas abiertas: antes se decide qué pasa con cada una.
- «Tiene que ver» junta dos órdenes sin decir que sea el mismo fallo. No frena nada.
- El fallo se cuenta una vez, en la avería principal: `ordenes.parte_de` saca de los indicadores de fallos a las órdenes que ayudan en ella.
- No se admiten vueltas: si una orden depende de otra, la otra no puede depender de ella.
- Las uniones se quitan con un motivo, que queda en el historial de las dos órdenes.

## Consecuencias

- Las horas y los costes de cada orden siguen en la suya.
- Las horas de parada que cuentan son las de la avería principal.
- Quien solo avisó ve su aviso, no las otras órdenes.
