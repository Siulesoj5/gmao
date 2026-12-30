# 0058. Lo que se lleva por lotes dice de cuál es cada movimiento

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

Si un proveedor avisaba de que un lote había salido mal, no se podía saber si quedaba en el almacén ni en qué máquinas
estaba puesto. Tampoco había manera de ver que una grasa o una junta estaba caducada.

## Decisión

- Cada repuesto dice cómo se lleva: por cantidad, como hasta ahora, por lotes o con número de serie.
- Lo que hay de un lote **no se guarda**: es la suma de sus movimientos. Así no puede no cuadrar con ellos.
- Entrar, recibir, trasladar, gastar, devolver y contar dicen el lote. Con número de serie, uno por pieza.
- Lo que ya había cuando se empieza a llevar por lotes queda **sin apuntar** y se puede gastar. No se inventa su lote.
- Un lote caducado o retirado no sale a una orden. El día en que caduca todavía vale. Sí se puede devolver al proveedor.
- Con lotes apuntados ya no se cambia cómo se lleva el repuesto.
- Los costes no cambian: sale todo al precio medio.

## Alternativas descartadas

- **Elegir solo el lote que antes caduca.** Lo apuntado podría no ser lo que se ha cogido. Se propone el primero de la
  lista, y quien lo coge dice cuál es.
- **Repartir entre lotes lo que falta en un recuento.** Sería una suposición: se pide contar lote a lote.

## Consecuencias

- Lo que se recibe para revisar dice su lote al aceptarlo.
- El certificado se apunta por su número, sin adjuntar el archivo.
- Los números de serie son de cada organización y no salen a la base común.
