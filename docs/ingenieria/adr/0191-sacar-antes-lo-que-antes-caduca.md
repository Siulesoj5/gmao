# 0191. Sacar antes lo que antes caduca

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Al sacar un repuesto que se lleva por lotes, la lista empezaba por el que antes caduca, pero se podía coger cualquiera sin decir nada. Así se quedan lotes en la estantería hasta que caducan.

## Decisión

- Al gastar algo (en una orden, al dárselo a una persona o al meterlo en un maletín), el lote que antes caduca viene ya elegido.
- Para coger otro hay que decir por qué. Queda en el movimiento del almacén, con el lote que se dejó.
- Solo cuenta lo que se puede usar y está en ese mismo almacén: ni lo retirado, ni lo caducado, ni lo de otro sitio.
- Lo comprueba el servidor, no solo la pantalla.

## Consecuencias

- No se pide al trasladar, devolver al proveedor o mandar a arreglar: ahí no se gasta.
- Entre lotes sin caducidad no se exige ningún orden.
- Lo que hay sin lote apuntado se puede sacar sin explicar nada, porque no se sabe cuándo caduca.
