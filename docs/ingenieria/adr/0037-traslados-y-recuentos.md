# 0037. El almacén se cuenta entero, se traslada y se corrige con movimientos

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

Solo se podía contar un repuesto cada vez, desde su ficha. Para pasar material de un almacén a otro había que hacer dos
ajustes, y una entrada mal apuntada se arreglaba con otro ajuste que no decía a cuál se refería.

## Decisión

- Un **recuento** recoge todo lo que debería haber en un almacén. Quien cuenta no ve lo que dice el programa hasta que ha
  apuntado su cantidad.
- Se compara con las existencias **del momento de contar**, y al cerrar se apunta esa diferencia. Así se puede seguir sacando
  material mientras se cuenta. Las existencias no cambian hasta cerrarlo.
- Cuenta quien puede sacar repuestos; lo empieza y lo cierra quien gestiona el almacén. Si algo no cuadra se puede contar otra
  vez, y se conserva lo que salió la anterior. Cerrar sin contarlo todo pide explicarlo.
- Un **traslado** son dos movimientos en el mismo lote, uno que sale y otro que entra, al mismo precio. No se permite entre
  almacenes de distinto dueño, porque mover algo no cambia de quién es.
- **Corregir** apunta el movimiento contrario, enlazado con el que deja sin efecto. Cada uno se corrige una vez. Al quitar
  una entrada, el precio medio se despeja de la misma fórmula con la que entró (PGC, NRV 10.ª).

## Alternativas descartadas

- **Borrar o cambiar un movimiento.** Se perdería lo que se hizo y las existencias de cada día no se podrían rehacer.
- **Parar el almacén mientras se cuenta.** En un taller pequeño no se puede.

## Consecuencias

- Lo que viene de una orden o de un pedido se corrige desde allí, no aquí.
- El traslado es inmediato: no hay material «en camino» entre almacenes.
- El precio medio es exacto si no ha entrado nada más desde la entrada que se quita y no se ha gastado; si no, es el que sale
  de quitar su cantidad y su importe de lo que queda.
