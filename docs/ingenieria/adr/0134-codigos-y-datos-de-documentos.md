# 0134. Los códigos de los documentos se ponen solos y la ficha admite datos propios

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

El código de cada documento se escribía a mano, y dos personas podían ir a por el mismo. La ficha tenía los datos que trae el programa y ninguno más.

## Decisión

- Por cada tipo de documento se dice **cómo empieza el código, si lleva el año y cuántas cifras tiene el número**. El programa pone el siguiente al crear el documento. Se puede escribir otro a mano.
- El número es uno más que el mayor de la serie, contando **los códigos que tuvieron antes** otros documentos, porque pueden seguir escritos en un papel. Los huecos no se rellenan.
- Si dos personas crean uno a la vez, la base de datos no admite el repetido y la segunda recibe el siguiente.
- Cada organización añade **datos propios**: texto, número, fecha, lista, sí o no, u otro documento. Dice en qué tipo se piden y si pueden faltar: nunca, al guardar la ficha o al enviarlo a aprobar.
- Cada cambio de un dato sube su versión, y en cada documento queda con cuál se rellenó. Una opción quitada de la lista **sigue valiendo donde ya estaba**. Un dato que se deja de pedir se sigue viendo.

## Alternativas descartadas

- **Un patrón escrito con símbolos** (`MAN-{AAAA}-{###}`). Hay que aprenderlo y se escribe mal. Tres campos dan lo mismo.
- **Un contador guardado.** Se descuadra cuando alguien escribe un código a mano.
- **Cambiar qué es un dato** (de texto a número). Lo ya escrito no encajaría: se quita y se añade otro.

## Consecuencias

- Migración 0196: tres tablas nuevas. Lo que había no cambia hasta que alguien lo configura.
- Si se hace obligatorio un dato, los documentos que ya hay lo piden la próxima vez que se cambie su ficha.
