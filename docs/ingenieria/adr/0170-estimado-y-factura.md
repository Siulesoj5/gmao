# 0170. Lo estimado y la factura que llega después

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Para terminar una orden hecha por un proveedor había que escribir cuánto había cobrado, aunque su factura tarda a veces semanas. El número inventado se quedaba así para siempre, porque después no había dónde cambiarlo. El dinero que volvía de un gasto se apuntaba suelto, sin decir de cuál.

## Decisión

- Al terminar la orden, o al apuntar un gasto sin orden, se puede decir que la factura todavía no ha llegado. Lo calculado cuenta en lo gastado, y los costes dicen qué parte es un cálculo.
- Cuando llega, se pone su número y su importe. Se guarda lo que había antes. Cambiar un importe que ya se daba por bueno pide el motivo.
- Si el mes ya está cerrado no se toca: la diferencia cuenta en el primer mes abierto, como cualquier otro cambio tardío.
- El dinero que vuelve puede ser de un gasto concreto. Hereda su máquina y su partida, y entre todos los abonos no pueden pasar de lo gastado. Un gasto con abonos no se anula hasta anularlos.

## Consecuencias

- Las órdenes terminadas antes se quedan como están: se entiende que su importe es el definitivo, y se puede corregir.
- El programa no lleva la contabilidad: el número de factura es una referencia para encontrarla.
