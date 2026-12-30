# 0059. Los planes de un modelo son la plantilla de los de sus máquinas

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

Al dar de alta una máquina se copiaban los planes de su modelo y ahí acababa la relación. Si después se cambiaba un plan
en el modelo, había que ir máquina por máquina, y no se veía cuáles seguían con lo de antes.

## Decisión

- No hay otra tabla de plantillas: lo son los planes del modelo.
  Ahora llevan los mismos datos que un plan.
- Cada plantilla tiene un número que sube cuando cambia algo, y cada plan guarda de cuál salió y con qué número.
- En el modelo se ve, por máquina, qué plan **falta**, cuál **lleva lo de antes** y cuál es **distinto en esa máquina**,
  con lo que cambiaría.
- **Nada se propaga solo.** Quien gestiona el preventivo marca qué máquinas cambian, y queda apuntado en cada plan.
- Al pasar una plantilla no se toca cuándo se hizo, el proveedor, la inspección obligatoria ni si está parado.
- Un plan que ya funciona se puede guardar como plantilla de su modelo.

## Alternativas descartadas

- **Que el plan lea siempre la plantilla.** Un cambio en el modelo movería fechas de máquinas de otras organizaciones,
  porque los modelos son comunes a toda la instalación.

## Consecuencias

- Los planes que ya había no saben de qué plantilla salieron. Se emparejan por el nombre y se enseñan como distintos en
  la máquina hasta que se pasa la plantilla.
- Solo hay plantillas por modelo, no por familia de máquinas ni por función.
