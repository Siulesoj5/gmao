# 0180. Avisar de un repuesto parecido antes de darlo de alta

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

No se podía repetir un código ni la misma referencia del mismo fabricante, pero sí dar de alta «6205 2RS» cuando ya estaba «6205-2RS», o la misma pieza escrita con otras palabras. Cada repetido parte las existencias en dos y hace comprar lo que ya hay.

## Decisión

- Antes del alta se buscan los que se parecen: el mismo código o la misma referencia sin contar guiones, espacios ni mayúsculas, o una descripción con las mismas medidas y las mismas palabras.
- La descripción no cuenta si otro dato los distingue: otro fabricante, otra referencia u otra talla. Para las marcas que sirven igual ya están los equivalentes.
- Es un aviso y no un bloqueo: para seguir hay que decir en qué se diferencia, y eso queda en la ficha.
- Vale igual en el formulario, en el alta rápida y al cargar una hoja, con la columna «parecido_motivo». En la hoja, las filas también se comparan entre sí.
- Se comparan también los de baja, porque a veces lo que toca es volver a usarlos.

## Consecuencias

- Las reglas son exactas y no de parecido aproximado: avisan menos, pero lo que avisan se entiende.
- Cambiar la ficha de uno que ya está no vuelve a preguntar.
- Juntar dos que ya están repetidos es otra decisión.
