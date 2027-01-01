# 0130. Documentos por modelo y número de serie

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Un documento valía para todo, para unas máquinas o para una clase ([ADR 0029](0029-documentos-con-revisiones.md)). Los manuales del fabricante son de un modelo, y a veces solo de unos números de serie. Con la clase entera, una máquina enseñaba manuales que no eran suyos.

## Decisión

- Un documento puede valer para un modelo entero o para un tramo de números de serie, abierto por un lado si se quiere. Se pueden poner varios tramos.
- El número de serie se compara por sus letras y por el número del final, sin distinguir mayúsculas: «A-0990» es menor que «A-1200». Los dos extremos tienen que empezar igual.
- Se pueden quitar máquinas a mano. Esa exclusión manda sobre todo lo demás, también sobre «para toda la organización».
- **Si la máquina no tiene número de serie, o no se puede comparar, el documento no se da por bueno.** La ficha del documento dice de qué máquinas no se sabe, para completar el dato.
- La regla está en un solo sitio, en SQL y en TypeScript, y una prueba comprueba que dicen lo mismo. La usan la lista de documentos, lo que se apunta en cada orden, los documentos que faltan, a qué afecta un cambio y el aviso al retirar uno por riesgo.

## Consecuencias

- Una máquina sin modelo del catálogo no recibe los documentos de modelo.
- Al corregir un número de serie cambian los documentos de la máquina desde ese momento. Los que ya se apuntaron en órdenes no.
