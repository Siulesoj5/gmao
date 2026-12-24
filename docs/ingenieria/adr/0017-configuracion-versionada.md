# 0017. La configuración de cada organización se versiona y los cambios de riesgo se aprueban

- Estado: Aceptada
- Fecha: 2026-12-22

## Contexto

Los módulos y ajustes de cada organización se heredan de las de arriba (ADR 0012 y 0013), pero un cambio se aplicaba y
se perdía lo que había antes: no se podía saber quién cambió qué y por qué, ni volver atrás. Además, todos los
cambios pesaban lo mismo. Apagar un módulo, tocar un umbral de gasto o imponer algo a las organizaciones de debajo se
hacía igual que cambiar los días de aviso, sin que nadie más lo viera. Y dos personas que editaban a la vez podían
pisarse sin enterarse.

## Decisión

- **Catálogo con categoría y riesgo.** Cada ajuste lleva tipo, categoría (técnico, funcional, organizativo, operativo
  o presentación) y riesgo (normal o alto) en `features/organizaciones/domain/herencia.ts`. Un parámetro técnico solo
  lo cambia, desde la organización central, quien tiene `ajustes.gestionar`. Ahora mismo ningún ajuste es técnico,
  pero la regla está probada.
- **Versiones.** Cada cambio aplicado guarda una versión (`configuracion_versiones`): número correlativo, autor, fecha,
  origen, motivo, lo puesto en la organización después y la lista de cambios con su antes y su después. Antes del
  primer cambio se guarda lo que había, como versión «inicial». Las versiones no se cambian ni se borran, y unos
  disparadores lo impiden en la propia base. Restaurar una versión crea otra nueva.
- **Una sola puerta.** El cambio a mano, la restauración y la plantilla pasan por la misma comprobación
  (`comprobarPeticion`): lo impuesto desde arriba, los valores, las dependencias entre módulos y los parámetros técnicos.
- **Cambios de riesgo.** Son de riesgo alto apagar un módulo, cambiar un ajuste de riesgo alto o cambiar lo que se
  impone a las de debajo (`motivosDeRiesgo`). Si la organización tiene puesto «aprobar_cambios_de_riesgo», el cambio
  pide motivo y queda pendiente (`configuracion_cambios`). Se avisa a quien administra la organización, y lo aprueba o
  lo rechaza otra persona. Quien lo pidió solo puede anularlo. Quitar esa misma opción también es un cambio de riesgo.
- **Cambios programados.** Con fecha de efecto (de mañana a un año), el cambio queda guardado y lo aplica la tarea
  programada ese día, apuntando como «sistema». Al aplicarlo se vuelve a comprobar todo. Si entretanto ya no se puede
  (por ejemplo, porque la central lo ha impuesto), queda «no se pudo aplicar», con el motivo, y no toca nada.
- **Plantillas.** Se guarda lo puesto en una organización y se puede usar en ella y en las de debajo. Antes de
  aplicarla se ven las diferencias y lo que se deja fuera porque lo impone una de arriba. Lo que la plantilla no trae
  se queda como está. Las plantillas no se borran: se archivan.
- **Cambios a la vez.** La configuración lleva el número de la última versión. Si un cambio manda una
  `version_esperada` que ya no es la actual, recibe un 409 y no se pisa nada.

## Alternativas

- **Guardar solo el apunte de auditoría.** Dice qué pasó, pero no deja comparar ni restaurar sin reconstruir el estado
  apunte a apunte.
- **Versionar todo el estado resuelto, con lo heredado.** Restaurar una versión pisaría lo que haya cambiado arriba
  después. Por eso se guarda solo lo propio de la organización: lo heredado y lo impuesto siguen mandando.
- **Aprobar siempre los cambios de riesgo.** Una planta con un solo administrador no podría cambiar nada. Por eso la
  aprobación es una opción de cada organización, y la central puede imponerla a todas.

## Consecuencias

- Cada cambio de la configuración queda explicado y se puede deshacer sin perder la historia.
- Lo que espera aprobación no se aplica antes de tiempo, y lo programado se vuelve a comprobar el día que toca.
- La exportación e importación de configuraciones entre instalaciones queda para el incremento de intercambio.
- Entre aplicar un cambio guardado y marcarlo como aplicado no hay un candado de base de datos: dos aplicaciones a la
  vez del mismo cambio son muy improbables (la aprobación es manual y la tarea programada pasa cada hora), y la segunda
  daría «no hay nada que cambiar».
