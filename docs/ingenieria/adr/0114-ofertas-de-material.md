# 0114. Comparar precios de varios proveedores antes de comprar

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Lo aprobado pasaba a un pedido eligiendo proveedor a ojo. Si alguien pedía precio a varios, las respuestas se quedaban en el correo y no se sabía por qué se compró a uno y no a otro. Para los trabajos sí había ofertas; para el material, no.

## Decisión

- Se pide precio de una solicitud **aprobada**, no antes: así nadie gasta el tiempo de un proveedor en algo que no se va a comprar. Sigue sin ser obligatorio.
- Cada proveedor contesta cosa por cosa: precio, cuánto tiene y en qué se diferencia de lo pedido. Lo que no se rellena es que no lo tiene. Aparte, portes, plazo, garantía y hasta cuándo vale.
- El total cuenta lo que hace falta y los portes. **Una oferta a la que le faltan cosas sale siempre detrás de las completas**, porque su total parece más bajo de lo que es.
- No hay una nota única que decida. Se ordena por precio, plazo, garantía o valoración y elige una persona.
- Se puede repartir entre varios, cosa por cosa. Hay que decir por qué si no es lo más barato, si solo hay un precio, si no es justo lo pedido o si lleva portes.
- Si cuesta más de lo aprobado, lo elige quien podría aprobar ese importe.
- Lo elegido pasa al pedido en borrador con el precio de la oferta, por el mismo camino que un pedido normal: nunca se pide más de lo aprobado.
- Una oferta que cambia no se pisa: se guarda la nueva y la de antes queda como sustituida. Una caducada no se puede elegir.

## Consecuencias

- El programa no escribe al proveedor: prepara el mensaje para copiarlo y apunta a quién se le ha pedido.
- Los pedidos no tienen portes aparte. Se apuntan en las notas del pedido y no entran en el precio medio del almacén.
- Todo en euros y sin IVA.
