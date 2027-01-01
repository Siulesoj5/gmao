# 0192. Comparar máquinas iguales

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Los indicadores se veían de una máquina o de todas. Para saber si un torno falla más que su gemelo había que abrir las dos fichas y apuntar las cifras aparte.

## Decisión

- Una página compara las máquinas del mismo modelo o, si no, de la misma clase, en las fechas que se elijan: horas de uso, averías, MTBF, MTTR y disponibilidad. Son las mismas fórmulas que en el resto de la aplicación (UNE-EN 13306:2018).
- La fila de todas juntas suma horas y averías. No es la media de las medias.
- Se avisa de la que falla más del doble que las demás por hora de trabajo, con al menos tres averías. Es un criterio propio para saber dónde mirar, no de una norma.
- De cada máquina se dice qué falta apuntar: las horas de uso o cuánto paró en alguna avería. La que no tiene horas no entra en la comparación.

## Consecuencias

- Sin horas de uso apuntadas la comparación vale poco, y se ve.
- Dos máquinas de la misma clase pueden ser muy distintas: se avisa en la página.
