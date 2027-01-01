# 0159. Datos propios en las no conformidades

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Cada empresa necesita apuntar algo suyo cuando algo sale mal: el lote, el albarán, el turno. Se escribía en la descripción, donde no se puede buscar ni exigir.

## Decisión

- Cada organización añade los datos que quiera, en todas las no conformidades o solo en las de un tipo. Son un texto, un número, una fecha, una opción de una lista o sí o no. Se comprueban con las mismas reglas que los datos propios de los documentos.
- Un dato puede hacer falta al apuntarla o para cerrarla. Lo que hace falta al apuntarla también se pide para cerrarla, porque hay no conformidades que abre el programa desde un control o una auditoría.
- Lo que es un dato no cambia después. Su nombre, sus opciones y si hace falta, sí.
- Cada respuesta guarda el nombre y la versión que tenía el dato al rellenarla. Cambiarlo o dejar de pedirlo no cambia lo ya apuntado.

## Consecuencias

- Migración 0318: dos tablas vacías.
- Como mucho, 30 datos en uso por organización.
- Las que están abiertas cuando se añade un dato obligatorio lo necesitan para cerrarse. Las cerradas no se tocan.
