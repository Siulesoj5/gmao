# 0060. Retención por categoría y bloqueos por investigación

- Estado: Aceptada
- Fecha: 2026-12-30

## Contexto

El cierre de una organización ([0044](0044-cierre-de-organizaciones.md)) fija cuántos días se conservan sus datos y,
pasado el plazo, permite eliminarla, que borra los datos personales de su gente. Pero el plazo lo elegía quien cerraba,
sin nada que dijera cuánto hay que conservar cada cosa. Tampoco había forma de impedir la eliminación mientras dura una
investigación, por ejemplo la de un accidente.

## Decisión

- **Retención por categoría.** Cada organización dice cuántos días conserva cada categoría de datos después de
  cerrarse (órdenes, auditoría, documentos, personas, medidas, almacén y costes) y la base que lo pide. El programa no
  trae plazos legales, porque dependen del país y de cada contrato. Cada cambio pide motivo y queda en la auditoría.
- **El cierre respeta la retención.** No se puede empezar un cierre que conserve menos días que la retención más larga.
- **Bloqueos por investigación.** Se ponen con motivo y, si lo hay, número de expediente, sobre todo o sobre una
  categoría. Mientras haya uno sin levantar, ni la organización ni las que cuelgan de ella se pueden eliminar. El
  intento se rechaza con el motivo del bloqueo y queda en la auditoría. Levantarlo pide motivo.
- Solo quien administra la organización ve y cambia su retención y sus bloqueos.

## Consecuencias

- Por ahora la única purga es eliminar una organización: el bloqueo la para entera aunque solo afecte a una
  categoría. Si llega una purga por categoría, mirará el bloqueo de su categoría.
- El número 0060 sigue a los que usa el otro trabajo en curso (0050–0059).
