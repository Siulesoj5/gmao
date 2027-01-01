# 0132. Lo que hay que atender de los documentos

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Lo que caduca, lo que nadie ha leído, las copias en papel viejas y las órdenes que siguen con una revisión retirada se veían cada uno en su ficha. Quien lleva los documentos tenía que abrirlos uno a uno.

## Decisión

- Una pantalla junta lo pendiente por orden de prisa. No guarda nada: se calcula al abrirla, con lo que puede ver cada persona.
- **El programa no abre los enlaces al original.** Las direcciones las escriben las personas, y que el servidor las visitara solo sería una puerta para pedirle que entrara donde no debe. Además muchas piden clave, y dirían que no funcionan. Lo mira una persona y queda quién y cuándo; a los 180 días se vuelve a pedir.
- Solo se marca el enlace de una revisión aprobada, que ya no cambia. Arreglarlo es preparar otra revisión.
- Un documento que no puede faltar se puede pedir solo para las máquinas que tienen un plan de mantenimiento en marcha.

## Consecuencias

- Cada grupo enseña como mucho 100.
