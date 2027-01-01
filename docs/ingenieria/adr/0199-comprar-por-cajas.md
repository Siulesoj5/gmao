# 0199. Comprar por cajas y guardar por unidades

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

El almacén cuenta en la unidad en que se gasta, pero muchos proveedores venden en cajas, rollos o bidones. Ya se apuntaba el lote de venta, sin decir de qué era, y al recibir había que multiplicar a mano.

## Decisión

- Cada proveedor de un repuesto dice en qué lo vende. Cuántas unidades trae es el lote que ya existía: no hay dos números que puedan no coincidir.
- El almacén, los precios, los mínimos y los costes siguen siempre en la unidad del repuesto. El envase solo sirve para leer y escribir cantidades.
- Mientras el pedido es un borrador se enseña lo que dice hoy el proveedor. Al enviarlo se guarda en cada línea, y un cambio posterior no altera lo pedido.
- Al recibir se puede escribir por envases o por unidades. Si una caja llega incompleta, se apunta por unidades.

## Consecuencias

- Los pedidos enviados antes de este cambio se ven como hasta ahora, sin envase.
- El precio apuntado es siempre de una unidad. El de la caja se calcula y se enseña al lado.
