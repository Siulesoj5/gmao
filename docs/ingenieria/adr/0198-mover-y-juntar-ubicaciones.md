# 0198. Mover y juntar ubicaciones viendo antes lo que cambia

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Al cambiar una ubicación de sitio se movía con ella todo lo de dentro, sin avisar de cuántas máquinas eran y sin que quedara en su historial. Y dos ubicaciones que eran la misma no se podían juntar.

## Decisión

- Mover ya no está entre los cambios de la fila. Tiene su formulario, que enseña la ruta de antes y la de después, cuántos sitios, máquinas, almacenes, puestos e instrumentos van con ella, y qué objetivos y pantallas de taller pasarán a contar con otras máquinas. Hay que decir por qué.
- Si no se puede, se dice la razón antes de intentarlo: haría un bucle, hay otra con ese nombre o algo grande quedaría dentro de algo pequeño.
- Al juntar, todo pasa a la que se queda. La otra queda de baja, no se borra, porque los inventarios cerrados la nombran. No se junta con un inventario abierto, ni si las dos tienen un área de calidad.
- Los objetivos de la que desaparece se quedan con ella y dejan de contar. Pasarlos cambiaría lo que se midió en la otra.
- Cada máquina guarda en su historial la ruta que tenía y la nueva.
- Si entre tanto cambia lo que hay dentro, no se hace y se pide mirarlo otra vez.

## Consecuencias

- No se deshace con un botón. Una ubicación movida se puede devolver a su sitio; dos juntadas no se separan solas.
- Las órdenes cerradas no se tocan.
