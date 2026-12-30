# 0026. La vida de cada máquina queda apuntada

- Estado: aceptada
- Fecha: 2026-12-28

## Contexto

La ficha solo decía cómo está la máquina ahora. Al trasladarla o darla de baja se perdía dónde había estado, cuándo y por
qué; al cambiarle el código, su etiqueta QR dejaba de servir; y dos personas podían pisarse los cambios sin saberlo.

## Decisión

- Los traslados y los cambios de código, conjunto, criticidad y estado se guardan en `activo_eventos`, con la fecha en que
  pasaron, la fecha en que se apuntaron y quién. Trasladarla o cambiarle el código exige un motivo.
- «Antes» y «después» se guardan como texto: el historial tiene que decir lo que se leía ese día, aunque luego cambie el
  nombre de la ubicación.
- El código que deja de usar pasa a `activo_alias`: su etiqueta sigue llevando a la máquina y no se le da a otra.
- La baja y la vuelta al uso son operaciones propias, no un estado más de la ficha. La baja pide qué se hace con la máquina,
  enseña lo que queda a medias y para sus planes. Una máquina de baja no admite órdenes ni planes nuevos.
- Al volver al uso, sus planes siguen parados: alguien tiene que revisarlos.
- La ficha lleva `version`: si otra persona la ha cambiado mientras tanto, no se guarda encima.

## Alternativas descartadas

- **Sacar el historial del registro de actividad.** Es de quien administra, no de quien mantiene la máquina, y no guarda
  cuándo pasó de verdad, solo cuándo se apuntó.
- **Impedir la baja con órdenes abiertas.** Una máquina que se quema se da de baja con su orden abierta: basta con saberlo.

## Consecuencias

- Las máquinas de antes empiezan con el historial vacío.
- La máquina que se para por una avería no se apunta aquí: eso ya está en su orden.
- Un apunte con un error se corrige haciendo otro cambio, no se edita. Falta una rectificación que lo diga expresamente.
- El historial no se copia a los entornos de prueba.
