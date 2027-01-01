# 0129. Previsión del consumo de cada repuesto

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

El almacén sugería cuándo pedir con el gasto medio del último año. Muchos repuestos se gastan de vez en cuando, y con ellos la media engaña. Tampoco se podía ver qué pasaría con menos existencias sin probarlo de verdad.

## Decisión

- Se mira lo gastado en cada uno de los últimos 24 meses enteros, sin las devoluciones ni el material de terceros.
- Se prueban cuatro métodos: la media de 12 meses, la de 3, el suavizado exponencial (α = 0,2) y el de Croston corregido (α = 0,1), pensado para lo que se gasta de vez en cuando. Cada uno prevé los últimos meses solo con los anteriores y se usa el que menos se equivoca. Se enseña cuánto.
- Con menos de 6 meses se usa la media y se avisa de que no se ha podido comprobar.
- Se dice cómo se gasta (regular, de vez en cuando, en cantidades muy distintas) con los cortes de Syntetos, Boylan y Croston (2005).
- **Probar otra forma de pedir** repite el último año día a día con el punto de pedido y la cantidad que se pongan. Se ve el dinero parado de media, los días con alguna pieza pendiente y cuántos pedidos habrían hecho falta, al lado de la forma de ahora.
- Nada de esto cambia el repuesto: quien lleva el almacén decide y lo cambia en su ficha.

## Consecuencias

- Se calcula al mirarlo y no se guarda.
- No sabe de paradas ni de trabajos previstos: eso lo dice la planificación.
- Un año es una sola muestra. Que no faltara nada no asegura que no falte el siguiente, y la pantalla lo dice.
