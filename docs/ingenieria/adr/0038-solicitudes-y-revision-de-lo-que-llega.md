# 0038. Se pide antes de comprar y se revisa antes de usar

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

Quien necesitaba un repuesto se lo decía de palabra a quien lleva el almacén, y no quedaba quién lo pidió ni quién lo aprobó.
Todo lo que llegaba de un proveedor se podía usar al momento, también lo que venía mal.

## Decisión

- Una **solicitud de compra** dice qué hace falta, cuánto, para qué y cuánto cuesta más o menos. Se puede pedir algo que no
  está en el catálogo: se describe, y se elige el artículo al pasarlo al pedido.
- Cada organización pone un importe. Por debajo decide quien lleva el almacén; desde ahí, quien aprueba las compras. Lo que
  pide uno mismo lo decide otra persona, salvo que apruebe las compras.
- Se aprueba todo, una parte o nada. Si se quita algo hay que explicarlo, y cada decisión se guarda.
- Lo aprobado pasa a pedidos en borrador, y cada línea queda unida a la suya. Lo pedido **se calcula** sumando los pedidos sin
  cancelar, así que al cancelar uno vuelve a estar por pedir, y nunca se pide más de lo aprobado.
- Lo que llega y hay que mirar se queda **fuera de las existencias** hasta que alguien lo acepta. Cada artículo dice si se
  revisa siempre, y al recibir se puede pedir para cualquiera.
- De lo que no vale se dice por qué y qué se hace: que lo repongan (el pedido vuelve a esperarlo), devolverlo o tirarlo. Cuenta
  como incidencia del proveedor. Lo que ya había entrado se devuelve con un movimiento unido a su pedido, y el precio medio se
  despeja como al corregir una entrada ([ADR 0037](0037-traslados-y-recuentos.md)).

## Alternativas descartadas

- **Un almacén de cuarentena.** Lo que hay en un almacén cuenta como existencias en todas las cuentas del programa, y habría
  que restarlo en cada una.
- **Varias aprobaciones en cadena.** Una persona y un importe bastan para un taller; se puede añadir sin cambiar lo guardado.

## Consecuencias

- Quien lleva el almacén puede seguir haciendo pedidos sin solicitud.
- Al pasar una solicitud a un pedido no se redondea al lote del proveedor, porque sería pedir más de lo aprobado.
- Una entrada sin pedido no se revisa: la apunta alguien que ya tiene la pieza delante.
- Las fotos de lo que llega mal todavía no se guardan en la revisión.
