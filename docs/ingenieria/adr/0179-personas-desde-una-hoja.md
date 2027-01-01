# 0179. Las personas se traen de una hoja y entran sin contraseña

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Máquinas, repuestos y planes ya se cargaban de una hoja; las personas había que darlas de alta una a una, pensando una contraseña para cada una.

## Decisión

- Se cargan como lo demás: primero se simula, se dice qué falla en cada fila y entran todas o ninguna. Valen las correspondencias para otro programa.
- El rol, la especialidad, la tipología y quien responde de cada persona tienen que existir ya. El rol hay que decirlo siempre. El de soporte y el de la plataforma no se dan desde una hoja.
- Un email que ya tiene cuenta, o repetido en la hoja, es un duplicado.
- La hoja no lleva contraseñas: una hoja con contraseñas acaba en correos y carpetas. La persona queda dada de alta y se le puede asignar trabajo, pero no entra hasta que se le da una.
- «Dar contraseña a quien no tiene» pone a cada una la suya, al azar y de un solo uso, y baja la lista para repartirla. Se hace de una en una, porque calcular el resumen de una contraseña es caro a propósito y muchas en una sola petición pasarían del tiempo que se deja a cada una.
- En el historial de cargas queda la fila y no el email, para que al borrar los datos de alguien no siga ahí.

## Consecuencias

- La lista de contraseñas solo existe en el archivo que se baja: si se pierde, se le pone otra a cada persona.
- Cambiar a las que ya están desde la hoja no se hace: eso sigue en su ficha.
