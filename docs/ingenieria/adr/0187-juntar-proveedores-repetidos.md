# 0187. Juntar proveedores repetidos

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Un mismo proveedor puede estar dado de alta dos veces: con «S.L.» y sin ello, o una vez para repuestos y otra para servicios. Sus cifras, sus papeles y sus contratos quedan repartidos. El alta ya impedía repetir el código y el nombre, pero no encontraba los parecidos ni había forma de juntarlos.

## Decisión

- Una página enseña las parejas que se parecen: por el NIF, por el nombre sin la forma jurídica o por el teléfono, el correo o la web. Con dos NIF distintos no se proponen. No se junta nada solo.
- De cada pareja, una persona con permiso sobre las tablas comunes dice por qué son dos empresas, y deja de salir, o las junta diciendo por qué.
- Antes de juntar se ve lo que pasa de una a otra, los datos que se completan y lo que lo impide: NIF distintos, una valoración o una revisión sin decidir, u ofertas de las dos para lo mismo.
- Pasa lo que está vivo: máquinas, contratos, planes, repuestos, órdenes abiertas, pedidos sin recibir, papeles, personas y lo que tenga fuera o por contestar. Lo terminado no se toca.
- La que se quita queda de baja y su ficha dice cuál es ahora. No se puede volver a dar de alta ni juntar otra vez.
- Las cifras de la que queda cuentan también lo que hicieron las juntadas.

## Consecuencias

- No se puede deshacer: lo que pasó queda apuntado, pero volver a separarlas es a mano.
- Las valoraciones ya aprobadas se quedan en la ficha de la que se quitó, porque se hicieron con sus datos. Si la última no era buena, se avisa antes de juntar.
- Los proveedores son comunes a todas las organizaciones, así que juntar afecta a todas.
