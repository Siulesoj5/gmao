# ADR 0136: a qué más le pasa lo mismo que a una no conformidad

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Una no conformidad apuntaba una sola máquina u orden, y «a qué más puede afectar» era un texto. Con un texto no se sabe qué se ha mirado de verdad ni qué queda. Tampoco se decía a qué perjudica, si ya había pasado otras veces ni quién autoriza aceptar algo que no cumple. La ISO 9001:2015, apartado 10.2.1, pide decidir si existen casos parecidos, y el 8.7.2, guardar quién autoriza una concesión.

## Decisión

- `no_conformidad_alcance` es la lista de lo que puede estar igual: máquinas, órdenes, aparatos, lotes escritos a mano y otras no conformidades. Cada cosa se da por buena o por afectada, con quién la miró y cuándo. Lo mismo no se apunta dos veces: lo impide un índice único.
- Con un botón entran las demás máquinas del mismo fabricante y modelo que no estén de baja.
- Mientras quede algo sin mirar no se puede cerrar. Cuenta todo, también lo que es de máquinas que esa persona no ve. Las no conformidades enlazadas no se miran: cada una tiene su ficha.
- Lo mira quien hace órdenes; la lista la cambia quien planifica. Lo ya mirado no se borra, se vuelve a mirar.
- Una máquina afectada enseña la no conformidad en su ficha.
- A qué perjudica se dice en cinco apartados: seguridad, ambiente, producción, coste y calidad. «Sin valorar» es distinto de «no» y se ve. No obliga a nada para cerrar.
- La ficha enseña las del último año de la misma máquina, proveedor o aparato, para decidir si se repite. Es un cálculo, no se guarda.
- Aceptarlo así necesita que alguien lo autorice, y otra persona si la organización pide que otra persona valide las órdenes. Si cambian las condiciones, hay que volver a autorizarlo.
- Al dar una por repetida, su lista y su máquina pasan a la que se queda. La repetida no se borra.

## Consecuencias

- Las abiertas que ya estaban aceptadas así tienen que autorizarse antes de cerrarlas. Las cerradas no cambian.
- El texto «a qué más puede afectar» se queda para explicar el porqué.
