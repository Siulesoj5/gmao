# 0208. Códigos y etiquetas del almacén

- Estado: aceptada
- Fecha: 2027-01-02

## Contexto

Un repuesto solo se encontraba por su código o su referencia. El código de barras del envase no servía, al cambiarle el código se perdía el de antes, y solo las máquinas y los aparatos de medida tenían etiqueta.

## Decisión

- Cada repuesto puede tener otros códigos: el de barras, el del proveedor, el que tenía antes, una etiqueta de radio u otro. Se comparan en mayúsculas y sin espacios, y cada uno es de un solo repuesto.
- Al cambiar el código de un repuesto, el de antes se guarda solo y no se le puede dar a otro.
- «Leer un código» admite lo que escribe un lector de mano. Abre lo que sea si solo hay una cosa; si hay varias, elige la persona; si no hay ninguna, se le puede poner a un repuesto.
- Hay etiquetas de 62 × 29 mm con QR para repuestos y huecos. Llevan el código, el nombre y la dirección. Las existencias no, porque lo impreso se queda viejo.
- De las direcciones leídas solo se abren las de esta misma web.

## Consecuencias

- Una etiqueta de radio se trata como otro código más: basta un lector que lo escriba.
- Quien lea una etiqueta tiene que entrar con su cuenta para ver algo.
