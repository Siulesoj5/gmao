# 0214. Un paso puede pedir un archivo, una firma o una tabla

- Estado: aceptada
- Fecha: 2027-01-02

## Contexto

Los pasos de una gama se marcan, se miden, se eligen o se escriben. Para mirar lo mismo en ocho rodamientos había que poner ocho pasos, el informe de un laboratorio iba suelto entre las fotos y nadie daba por bueno el trabajo dentro de la orden.

## Decisión

- **Tabla.** La gama dice qué se apunta (medir con sus límites, bien o mal, escribir) y, si siempre son los mismos, en qué puntos. Sin puntos, las filas las pone quien hace el trabajo. Se puede guardar a medias; el paso queda hecho cuando no falta nada que medir ni marcar, y mal si algo está mal.
- Cada columna y cada punto tienen un número que no cambia al moverlos ni al cambiarles el nombre, y que no se vuelve a dar. Así se sigue un punto de una orden a otra. Lo escrito se guarda casilla a casilla en `orden_tarea_casillas`, con sus límites de ese día.
- **Archivo.** El paso no vale sin un archivo de la orden apuntado a él. Se vuelve a mirar al terminar, por si se ha borrado.
- **Firma.** Firma quien ha entrado, con su nombre y la hora: conforme, o no conforme y por qué. Puede firmar quien usa la máquina aunque no trabaje en la orden, si puede verla. Un paso puede exigir que no firme quien hace el trabajo. No tiene «no aplica»; para que a veces no salga están las condiciones.
- Se firma lo que hay hecho hasta ese paso. Si luego cambia un paso anterior, la firma se quita. Solo la quita a mano quien la puso.

## Consecuencias

- Es una firma interna, con la cuenta de cada persona. No es una firma electrónica cualificada del Reglamento (UE) 910/2014.
- Las tablas no dicen con qué aparato se ha medido. Si hace falta, se usa un paso de medir.
- El expediente de la orden tiene un apartado más. Las órdenes cerradas antes no lo tienen en su sello, y eso cuenta como vacío.
