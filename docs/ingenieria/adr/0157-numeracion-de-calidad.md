# 0157. Numeración de calidad

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Las no conformidades, las auditorías y los controles enseñaban el identificador de la base de datos, que es común a todas las organizaciones. Cada una veía saltos en sus números sin saber por qué, y no podía usar los de su propio sistema de calidad.

## Decisión

- Cada organización lleva su cuenta de cada una de las tres cosas, desde el 1. Puede ponerle un principio, el año y las cifras, con las mismas reglas que los códigos de los documentos.
- El número lo pone la base de datos al guardar, con un disparador. Así da igual desde qué pantalla se apunte, y dos a la vez no pueden llevar el mismo.
- Se guarda por dónde va cada serie. Volver a un principio de antes sigue su cuenta, y un número dado no se repite aunque se borre lo que lo llevaba.
- El principio no puede acabar en un número: dos series distintas podrían dar el mismo.
- Con año, cuenta el día en que se apunta, no el día en que pasó.
- El número no cambia nunca. Los enlaces siguen usando el identificador interno.
- El buscador general encuentra las tres por su número o por su título.

## Consecuencias

- Migración 0316: dos tablas, una columna en tres tablas y tres disparadores. Lo que ya hay conserva el número que se veía, y la cuenta sigue desde ahí.
- Las órdenes y los pedidos siguen con su número corriente: está escrito en avisos, historiales y papeles.
