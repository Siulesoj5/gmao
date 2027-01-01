# 0117. Vistos buenos y documentos obligatorios

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Un procedimiento lo escribe una persona y lo aprueba otra, pero quien mejor sabe si está bien es quien hace el trabajo, y
no tenía dónde decirlo. Tampoco se sabía en qué máquinas faltaba el manual o el certificado hasta que hacía falta.

## Decisión

- Al enviar una revisión se puede pedir el visto bueno de hasta 20 personas, a todas a la vez o una detrás de otra. Sin
  nadie, todo sigue como antes.
- Mientras falte alguno no se puede aprobar. Dar el visto bueno no es aprobar: eso lo sigue haciendo quien tiene permiso.
- A quien se le pide ve esa revisión mientras se está mirando, con sus archivos, aunque no prepare documentos. No ve las
  demás.
- Cualquiera de ellas puede devolverla con un motivo. Al enviarla otra vez se piden todos de nuevo, porque lo que
  miraron ha cambiado.
- El visto bueno es de cada uno: no lo da quien le sustituye. Si alguien no está, quien aprueba puede seguir sin el suyo
  y queda en el historial.
- Dar el visto bueno no cambia la versión del documento, para que dos personas puedan hacerlo a la vez.
- Una norma de la casa dice qué tipo de documento no puede faltar: en todas las máquinas o en las de una clase, y si se
  quiere, solo en las críticas. Cuenta el documento que vale hoy y no ha caducado, sea de la máquina, de su clase o
  general.
- Antes de aprobar o retirar se ve a cuántas máquinas, trabajos abiertos, copias en papel, procesos y normas afecta.
- Al cambiar el código de un documento se guarda el de antes, y se sigue encontrando por él.

## Consecuencias

- No se impide trabajar en una máquina a la que le falta un documento: se avisa en su ficha.
- El historial guarda los comentarios de los vistos buenos aunque la revisión se devuelva.
