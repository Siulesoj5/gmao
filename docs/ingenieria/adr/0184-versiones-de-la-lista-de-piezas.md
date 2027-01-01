# 0184. Versiones de la lista de piezas

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

La lista de piezas de una máquina se sustituía entera al cambiarla. No quedaba qué llevaba antes, desde cuándo lleva lo de ahora ni por qué se cambió.

## Decisión

- Cada cambio guarda la lista entera, con su número, desde cuándo vale, por qué y quién. Si ya había lista, decir por qué es obligatorio.
- «Desde cuándo» puede ser un día pasado, pero no anterior al último cambio ni más adelante de hoy.
- También guardan versión los cambios que llegan por otro lado: desde la ficha del repuesto, al traer los de su modelo y al juntar dos repuestos repetidos. Si la lista queda igual, no se guarda nada.
- Delante de cada cambio se guarda lo que hubiera sin guardar, como «Como estaba» y sin fecha. Así no hace falta rellenar nada al empezar, y una vía que se olvide no pierde lo anterior.
- Se comparan dos versiones cualesquiera: qué entra, qué sale y qué cambia.

## Consecuencias

- Es lo que debería llevar. Lo montado de verdad, con sus fechas, sigue en los componentes.
- Las piezas se enseñan con el código y el nombre que tienen ahora.
- No se vuelve a una versión anterior con un botón: se cambia la lista y queda otra versión.
