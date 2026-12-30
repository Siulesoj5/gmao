# 0040. Historial de cambios con antes y después, y comparación de versiones

- Estado: Aceptada
- Fecha: 2026-12-30

## Contexto

La auditoría decía quién hizo qué, cuándo y por qué, pero el qué era un texto («nivel X, colgando de Y»). No se podía
saber qué valía un campo antes de un cambio ni comparar cómo estaba una ficha en dos momentos. Un cambio de una
persona ni siquiera se apuntaba.

## Decisión

- **Los cambios van en el apunte.** `auditoria.cambios` guarda, en el mismo apunte (y en la misma tanda que el cambio),
  la lista de campos que cambiaron: campo, nombre para la pantalla, lo de antes y lo de después, como texto. Lo que no
  cambia no se apunta. Como mucho 40 campos y 200 caracteres por valor. Los apuntes siguen sin poder cambiarse ni
  borrarse.
- **Dónde se apunta.** Al cambiar la ficha de una máquina (ubicación y conjunto, por su nombre), una persona, una
  organización (de quién cuelga y su responsable, por su nombre) y un código de una tabla maestra (también al aceptar
  un cambio de nombre propuesto).
- **Historial y comparación.** `GET /api/organizaciones/{id}/auditoria/historial?objeto=activo:12` da las versiones
  de una cosa con sus cambios. Con `a` y `b` (dos versiones), dice cómo estaba cada campo justo después de cada una:
  lo último que se le puso hasta ella o, si aún no se había tocado, lo que valía antes de su primer cambio. Lo puede
  ver quien administra la organización o tiene `auditoria.ver` en ella.
- **Lo restringido, sin valores.** Si quien mira no puede ver un campo restringido (ADR 0031), ve que cambió, pero no
  lo de antes ni lo de después, ni en la lista ni en la comparación.

## Alternativas

- **Una tabla de versiones por cada tabla.** Guarda la fila entera cada vez y la comparación es directa, pero dobla
  las escrituras y obliga a tocar cada tabla. La configuración ya tiene sus versiones (ADR 0017).
- **Guardar la fila entera en el apunte.** Más sencillo de escribir, pero repite lo que no cambia y llevaría a la
  auditoría campos que nadie ha tocado.

## Consecuencias

- La comparación sale del historial: si una cosa se cambió por otro camino que no apunta cambios, ese cambio no se ve.
  Lo de antes de que existiera esta columna no tiene valores.
- Los valores quedan en la auditoría de la instalación, nunca en la base global.
