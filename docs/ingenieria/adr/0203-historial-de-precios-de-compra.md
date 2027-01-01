# 0203. Guardar los precios que ha tenido cada proveedor

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Al cambiar el precio o el plazo de un proveedor se perdía el anterior. No se podía saber cuánto había subido ni de dónde salía el precio apuntado.

## Decisión

- Cada vez que cambia el precio, el plazo o la forma en que lo vende, se añade una fila con el día desde el que vale, de dónde sale y quién lo apuntó. Si se guarda lo mismo, no se añade nada.
- No se puede poner un día que no ha llegado, porque el precio nuevo se usa desde que se guarda. Tampoco uno anterior al último apuntado.
- La subida se calcula contra el precio anterior del mismo proveedor, marca y referencia.
- Al juntar dos repuestos o dos proveedores, el historial del que desaparece se queda con él.

## Consecuencias

- El historial empieza con lo que había apuntado el día de la migración.
- Todos los precios de compra están en euros, como el resto de los costes.
