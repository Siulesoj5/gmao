# 0107. El inventario del almacén se reparte en jornadas y tiene su propio día

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Un recuento (ADR 0037) cuenta un almacén de una vez. A fin de año se cuentan varios en días distintos, y lo que importa es lo que había el 31 de diciembre, no lo que había el día en que se contó cada estantería.

## Decisión

- Un **inventario** tiene unas fechas para contar y un **día del inventario**, que puede ser otro. Se reparte en **jornadas**: un almacén entero o una zona, que son los huecos que empiezan igual. Dos jornadas no se pisan.
- Cada jornada es un recuento de los de siempre. Solo al cerrarlo cambian las existencias.
- No se bloquea el almacén. Lo que decía el programa al acabar el día del inventario es lo que hay, menos lo que se movió después y sin los ajustes del propio inventario. A eso se le suma la diferencia encontrada, que no depende de qué día se contó.
- Una diferencia que vale más de lo marcado, o que deja órdenes sin un repuesto reservado, hay que **explicarla** antes de ajustar. Contar otra vez borra la explicación.
- Se puede contar en una **hoja**. Un cero es que no queda nada; vacío es que falta por contar. Se compara con lo que decía el programa cuando se contó, no cuando se pasa la hoja.
- Al cerrar se guarda lo que había, con su precio, y ya no cambia. Lo nuestro y lo de otros se suma por separado.
- Se puede copiar el de otro año: se copian las jornadas, no lo contado.

## Alternativas descartadas

- **Bloquear la zona mientras se cuenta.** Para el taller, y los movimientos ya dicen qué pasó y cuándo.
- **Apuntar el ajuste con la fecha del inventario.** Cambiaría meses que pueden estar ya cerrados. El ajuste lleva la fecha en que se hace.

## Consecuencias

- La migración 0170 añade tres tablas vacías y dos columnas con valor por defecto.
- El precio se guarda en la primera revisión automática después del día del inventario. Si el inventario se prepara más tarde, es el de ese momento.
- Una jornada que no se ha acabado se avisa a quien gestiona el almacén.
