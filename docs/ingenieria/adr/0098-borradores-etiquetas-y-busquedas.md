# 0098. Avisos a medias, etiquetas y búsquedas guardadas

- Estado: aceptada
- Fecha: 2026-12-31

## Contexto

Quien empezaba un aviso y no podía acabarlo perdía lo escrito. Las órdenes no se podían juntar por un tema que no fuera su tipo o su avería, y
había que volver a poner los mismos filtros cada día.

## Decisión

- Un **aviso a medias** se guarda en el servidor y solo lo ve quien lo escribe. No es una orden: no avisa a nadie, no tiene plazo y la pantalla
  dice que nadie lo ha recibido. Al enviarlo se borra. Como mucho 20 por persona, y los que nadie toca en 90 días desaparecen. Las fotos no se
  guardan.
- Las **etiquetas** salen de una tabla maestra. Las pone quien planifica, también en órdenes cerradas, y queda apuntado quién. Sirven para juntar y
  encontrar: «Garantía» no abre una reclamación ni «Obligatorio por ley» demuestra que se cumpla.
- Una **búsqueda guardada** son los filtros de la lista de órdenes con un nombre. Quien planifica la puede compartir con toda la organización o con
  un rol. Guarda filtros, no resultados: cada persona ve las órdenes que ya podía ver.
- Solo cambia una búsqueda quien la guardó. Quien planifica puede quitar una compartida por otra persona, y queda en el registro.

## Alternativas descartadas

- **Guardar el borrador en el navegador.** En el taller los ordenadores se comparten: lo leería la siguiente persona, y no se podría seguir en otro
  aparato.
- **Un estado «borrador» en las órdenes.** Contaría en listas, indicadores y numeración sin haberse enviado.
- **Etiquetas de texto libre.** Acabaría habiendo tres formas de escribir lo mismo.

## Consecuencias

- Migración 0162: cuatro tablas nuevas. Los datos que ya hay no cambian.
- Si se corta la conexión al enviar, lo escrito sigue en pantalla y se puede reintentar sin duplicar el aviso ([ADR 0021](0021-peticiones-repetidas.md)).
