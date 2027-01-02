# 0210. Lo gastado en consigna y por pagar

- Estado: aceptada
- Fecha: 2027-01-02

## Contexto

El material en consigna es del proveedor hasta que se gasta. Salía para las órdenes, pero no se sabía cuánto se le debía ni qué se le había pagado ya.

## Decisión

- Por cada almacén en consigna se suma lo que ha salido menos lo que ha vuelto y aún no se ha pagado. El precio que se propone es el que pide su dueño por ese repuesto o, si no consta, el precio medio. Se puede cambiar al pagar.
- Al pagarlo se apunta la factura o el albarán y se marcan los movimientos, que no vuelven a salir. Si entretanto se ha gastado algo más, hay que volver a mirarlo.
- Lo que se devuelve después de pagado queda a favor en la cuenta siguiente.
- Los recuentos, los traslados y los cambios de dueño no entran.

## Consecuencias

- No se apunta ningún gasto nuevo: el material ya cuenta en la orden para la que salió.
- La primera vez sale todo lo gastado desde que existe el almacén. Lo que ya estuviera pagado se apunta una vez, diciéndolo en el documento.
