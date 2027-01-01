# 0115. Una pieza arreglada no cuenta hasta que se comprueba

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Un motor quemado o una bomba con holgura se arreglan y vuelven a servir. No había dónde apuntarlos: se quedaban en una estantería sin que se supiera si estaban por arreglar, arreglados o rotos del todo, y alguna vez se montaba uno que no funcionaba.

## Decisión

- Una pieza pasa por cinco situaciones: por arreglar, arreglándose, arreglada por comprobar, vuelve a servir o se ha tirado. **Hasta que se comprueba no cuenta en las existencias.** No se puede saltar la comprobación.
- La apunta quien la quita de la máquina, desde la orden. Sacar una del almacén para arreglarla, y todo lo demás, es de quien lleva el almacén.
- La puede arreglar el personal propio o un proveedor. Si es de fuera, sale en la lista de lo que falta de los proveedores hasta que vuelve.
- Se pueden comprobar varias a la vez: las que funcionan entran y las que no, vuelven a arreglarse aparte o se tiran.
- Entra en el almacén a lo que valía al salir de él más lo que ha costado el arreglo, por la norma de registro y valoración 10.ª del Plan General de Contabilidad (Real Decreto 1514/2007). La que se quitó de una máquina ya se contó como gasto al ponerla, así que solo cuenta el arreglo.
- Avisa cuando arreglarla ya cuesta lo mismo que una nueva. No lo impide: puede que no se fabrique.

## Consecuencias

- El precio medio del repuesto baja cuando entran piezas arregladas. Es lo que han costado de verdad.
- El coste del arreglo no va a la orden en la que se quitó: va a la orden que use la pieza.
