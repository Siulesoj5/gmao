# 0197. Comprobar que cuadran las cuentas del almacén

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Lo que hay de cada repuesto se guarda aparte de sus movimientos, para no sumarlos cada vez. Las dos cosas se cambian juntas, pero un arreglo a mano en la base de datos o una carga mal hecha podían separarlas sin que nadie lo viera.

## Decisión

- Una página compara lo que dice el programa con la suma de lo que ha entrado y salido, repuesto a repuesto y almacén a almacén. Cada noche se mira, y si algo no cuadra se avisa a quien lleva el almacén. El aviso no se repite mientras no cambie.
- No se corrige solo. No se sabe cuál de los dos números está mal, así que alguien cuenta lo que hay y dice qué ha pasado. Las existencias se igualan a los movimientos y la diferencia con lo contado se apunta como un ajuste. Queda en el registro con los tres números.
- También se dice qué lotes tienen más salidas que entradas o suman más que el total, de qué hay más reservado que lo que queda, a qué órdenes ha vuelto más de lo que salió y qué salió sin precio en doce meses. Eso se arregla donde está el dato.
- Los almacenes copiados a un entorno de prueba empiezan con existencias y sin movimientos. No se comparan.

## Consecuencias

- Un ajuste hecho aquí cuenta como cualquier otro en los indicadores del almacén.
- Comparar lee todos los movimientos. Se hace al abrir la página y una vez cada noche.
