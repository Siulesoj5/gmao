# 0029. Documentos con revisiones, aprobación y vigencia

- Estado: aceptada
- Fecha: 2026-12-28

## Contexto

Los manuales y los planos eran archivos sueltos en cada máquina. No se sabía cuál era el bueno, nadie los aprobaba, el mismo
manual se subía una vez por máquina y al cambiarlo se perdía el de antes.

## Decisión

- El **documento** es la ficha (código, tipo, procedencia, para qué vale) y no cambia de una revisión a otra. Cada **revisión**
  lleva sus archivos, su texto o un enlace. Los archivos siguen en `adjuntos`, con su huella (ADR 0024).
- Una revisión pasa de borrador a pendiente de aprobar y de ahí a aprobada, o vuelve a borrador con lo que hay que corregir.
  Desde que se envía no se cambia nada de ella, y al aprobarla se guarda la lista de archivos con su huella.
- **Nunca valen dos a la vez**: la anterior deja de valer el día en que empieza la nueva, que puede ser más adelante. Lo
  impiden también dos índices de la base de datos.
- Quien consulta ve solo la que vale hoy. Los borradores, las antiguas y las retiradas las ve quien prepara o aprueba.
- En un documento marcado como de seguridad, no lo aprueba quien lo escribió, lo envió o subió algún archivo.
- **Retirar** lo quita de la vista en el momento. Si es por un riesgo, se avisa a quien planifica y a quien tiene trabajos
  abiertos en esas máquinas. No se para ni se cancela ninguna orden sola. Para que vuelva a valer hay que aprobar otra revisión.
- La fecha de revisión solo avisa, un mes antes, y el documento sigue valiendo. La caducidad es del propio documento (un
  certificado) y se enseña en rojo.
- Tres permisos: ver, preparar y aprobar.

## Alternativas descartadas

- **Añadir una versión a los archivos sueltos.** No dice para qué máquinas vale ni quién lo aprobó.
- **Cambiar solos los archivos que ya hay en las máquinas a documentos.** Habría que inventarse el tipo y la aprobación. Se quedan
  donde están.
- **Llamarlo firma.** Queda quién aprobó, qué y cuándo, pero no es una firma electrónica con valor legal.

## Consecuencias

- Los archivos siguen limitados a 1,5 MB, fotos o PDF. Un manual más grande se enlaza. Lo que hay al otro lado de un enlace puede
  cambiar sin que el programa lo sepa.
- Las gamas de trabajo todavía no tienen revisiones, y las órdenes aún no guardan qué revisión se usó.
- Los documentos no se copian a los entornos de prueba.
