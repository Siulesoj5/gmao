# 0113. La planificación dice qué día llega el material, y calla si no se sabe

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

La planificación decía que a una orden le faltaba material, pero no cuándo llegaría. Se programaba a ciegas o se iba a preguntar al almacén. Tampoco se sabía qué días se cuenta el almacén, y esos días cuesta más sacar repuestos.

## Decisión

- El día sale de los pedidos abiertos, por orden de llegada, hasta que hay bastante para lo que falta. Si a una orden le faltan varias cosas, vale el día de la que más tarda.
- **Si con lo pedido no basta, o un pedido no tiene fecha, no se dice ningún día.** Una fecha inventada es peor que ninguna.
- Mover una orden a un día anterior avisa, pero no lo impide: puede que el material llegue antes o se compre en otro sitio.
- Los días de recuento se enseñan en la semana. Desde la planificación no se cuenta ni se ajusta nada: eso es del almacén.

## Consecuencias

- Si dos órdenes esperan el mismo repuesto, las dos enseñan el mismo día aunque no alcance para ambas. Reparte el almacén.
