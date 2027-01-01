# 0111. El presupuesto de un trabajo guarda sus versiones y los precios con que se hizo

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Una orden solo podía llevar un importe estimado. No se sabía de qué salía, quién lo había aprobado ni qué cambió si después costaba más. Tampoco se podía valorar un trabajo que aún no tiene orden.

## Decisión

- Un presupuesto es de una orden, de una máquina o de ninguna de las dos. Sus líneas pueden ir por capítulos: unidades de obra, mano de obra, materiales, servicios, equipos, ofertas de un proveedor u otra cosa.
- El precio de una unidad de obra y el importe de una oferta se apuntan al guardar, con la versión de la unidad. Si luego cambian en su sitio, el presupuesto no se mueve.
- Cada porcentaje dice sobre qué se calcula: el descuento, sobre la suma; los gastos indirectos y los imprevistos, sobre la suma ya descontada; el margen, sobre el coste; y los impuestos, sobre el precio. El margen no cuenta como coste.
- Se aprueba con los mismos límites de importe que las compras. Por debajo del límite queda aprobado al enviarlo. Quien lo hizo no lo aprueba, y desde el segundo límite hacen falta dos personas.
- Lo aprobado no se cambia: se hace otra versión diciendo por qué. La anterior sigue valiendo hasta que se aprueba la nueva.
- Traer lo que lleva una gama copia las horas y los repuestos. No reserva nada.
- La hoja para el cliente enseña lo que se hace y el precio, sin costes ni margen. No es una factura.

## Alternativas descartadas

- Guardar solo el total. No explicaría en qué se fue el dinero.
- Recalcular con los precios de ahora. Cambiaría lo que ya se aprobó.
