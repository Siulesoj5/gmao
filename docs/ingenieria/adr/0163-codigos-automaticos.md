# 0163. Códigos que pone el programa

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Al dar de alta una máquina, un repuesto o un proveedor había que escribir su código. El formulario proponía el siguiente de la serie, pero cada uno podía seguir la suya y dos personas a la vez podían elegir el mismo.

## Decisión

- Quien administra dice, para cada cosa, cómo empieza el código, si lleva el año y cuántas cifras. Mientras no lo diga, hay que escribirlo, como antes.
- Si el código se deja vacío, lo pone el programa al guardar. Siempre se puede escribir otro.
- El número es uno más que el mayor ya usado con ese comienzo, también los escritos a mano y los que tuvo antes una máquina. Uno dado no se da otra vez.
- Un alta que no pasa las comprobaciones no gasta número.
- Cambiar la regla no cambia lo que ya tiene código. Lo que identifica a cada ficha por dentro tampoco cambia nunca.

## Consecuencias

- Migración 0322: una tabla vacía.
- Los códigos no se repiten en toda la instalación, así que si dos organizaciones usan el mismo comienzo, comparten la cuenta y a cada una le faltarán números.
- Al cargar una hoja sigue haciendo falta el código en cada fila: con él se reconoce lo que ya estaba.
