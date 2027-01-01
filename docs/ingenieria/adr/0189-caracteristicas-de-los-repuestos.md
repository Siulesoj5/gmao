# 0189. Características de los repuestos por familia

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

De un repuesto se guardaba el nombre, el fabricante y la referencia. Sus medidas iban escritas en la descripción, cada uno a su manera, y no se podía buscar «un rodamiento de 25 mm por dentro». Solo los rodamientos y los husillos tenían datos propios, y son los que necesitan los cálculos.

## Decisión

- Cada familia de repuestos dice qué características se piden: número con unidad y límites, texto, fecha, sí o no, o una de una lista. Se marca cuáles no pueden faltar. Son las mismas piezas que los datos técnicos de las máquinas.
- Cada cambio de la lista es una versión nueva con su motivo. Antes de guardar se dice a cuántos repuestos afecta. Lo que ya estaba puesto no se borra ni se convierte: queda en la ficha como dato que ya no se pide. Lo mismo pasa al cambiar un repuesto de familia.
- Si a un repuesto le falta algo obligatorio se puede usar igual, y sale como incompleto. Lo obligatorio que ya está puesto se corrige, pero no se vacía.
- Una página compara los repuestos de una familia, uno por fila, y los filtra por cada característica, por el fabricante y por el texto. El que no tiene puesta la medida por la que se filtra no sale, porque no se sabe si vale.
- Son comunes a todas las organizaciones, como el resto del catálogo. La lista la cambia quien lleva las tablas comunes.

## Consecuencias

- No se ha puesto ninguna lista de partida: qué medidas importan lo sabe cada taller.
- Los datos de rodamientos y husillos para los cálculos siguen aparte.
- De momento se ponen repuesto a repuesto, no desde una hoja.
