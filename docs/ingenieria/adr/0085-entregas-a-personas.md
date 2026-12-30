# 0085. Las herramientas y los EPI se entregan a una persona, y se sabe qué tiene y qué le falta

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

El almacén sabe cuántas herramientas hay, pero no quién las tiene. De los equipos de protección (EPI) no se sabe a quién se han dado, de qué
talla ni cuándo se cambian. El Real Decreto 773/1997 pide que la empresa los dé, los reponga y vigile que se usen.

## Decisión

- El catálogo es el del almacén: no hay otro. Un EPI es una **clase de artículo** con su tipo (de la lista de EPI), su talla y cada cuántos
  meses se cambia. Cada talla es un artículo, porque cada una tiene sus existencias.
- Se entrega de tres maneras: para que lo tenga, prestado con fecha de vuelta, o para gastar. **Sale del almacén en el mismo momento** con su
  movimiento, y vuelve con otro. Un préstamo no cuenta como consumo, así que no hace pedir más.
- Quien lo recibe dice si está bien. Queda su usuario y la hora. **No es una firma electrónica cualificada** (Reglamento (UE) 910/2014); si hace
  falta papel, se imprime el justificante para firmarlo.
- Lo que pasa después se apunta y no se borra: vuelve, vuelve estropeado, se pierde, se tira, se pasa a otra persona, se alarga o se comprueba.
  Pasarlo a otra persona no toca el almacén. Una pieza con número de serie estropeada vuelve apartada; lo demás que no vale no vuelve a contar.
- Los aparatos de medida también se prestan, solo si se puede medir con ellos y nadie los tiene. Si se pierden o se rompen, quedan fuera de servicio.
- **Lo que hace falta en cada trabajo** (dotación): EPI o herramientas, de dónde sale y quién lo hace. No cuenta lo que ya hay que cambiar ni lo que
  la persona ha dicho que no está bien. Si dos trabajos piden lo mismo, cuenta el que pide más.
- Se avisa de lo que no ha vuelto, de lo que hay que cambiar en 30 días y de lo que tiene quien ya no está.
- Lo da y lo ve quien lleva el almacén. Cada persona ve lo suyo en «Mi cuenta».

## Alternativas descartadas

- **Descontar del sueldo o sancionar por una pérdida.** El programa solo apunta qué pasó.
- **Decidir qué EPI hace falta.** Lo decide la evaluación de riesgos; aquí se apunta de dónde sale.
- **Un almacén por persona.** Llenaría la lista de almacenes y sus recuentos de cosas que no están en ninguna estantería.

## Consecuencias

- Migración 0099: cinco tablas nuevas y tres columnas en `repuestos`. Los datos que ya hay no cambian.
- Lo prestado no cuenta en el valor del almacén mientras está fuera.
