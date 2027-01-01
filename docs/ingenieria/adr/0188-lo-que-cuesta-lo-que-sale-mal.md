# 0188. Lo que cuesta lo que sale mal

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Las no conformidades decían qué pasó y qué se hizo, pero no lo que costó. Ese dinero estaba mezclado con el resto del mantenimiento y la dirección no podía saber cuánto se va en arreglar lo que salió mal.

## Decisión

- La ficha de cada no conformidad dice lo que ha costado: las órdenes hechas para arreglarla y los gastos que trajo. Las órdenes que se piden desde ella se apuntan solas; otras se añaden por su número. Cada orden cuenta en una sola.
- Un gasto sin orden puede decir por qué no conformidad es. El dinero que vuelve de él también.
- Una página de Costes suma cuatro cosas: arreglar no conformidades, los gastos que trajeron, las averías repetidas y el material que llegó mal y se tiró. Son los costes de fallos de Juran. Nada se cuenta dos veces: una orden de una no conformidad no cuenta como avería repetida.
- Una avería se repite si falla la misma pieza de la misma máquina en los 30 días siguientes a terminar el arreglo. Es la regla que ya usaban las cifras de los proveedores.
- Se ve mes a mes y comparado con el gasto de mantenimiento. La revisión por la dirección enlaza con sus mismas fechas.

## Consecuencias

- Las piezas malas de producción se cuentan, pero no se valoran: el programa no sabe lo que vale cada una.
- Las averías que no dicen qué pieza falló no pueden salir como repetidas.
- Lo que se gasta en evitar fallos no se suma aquí: es el preventivo, que ya tiene sus cifras.
