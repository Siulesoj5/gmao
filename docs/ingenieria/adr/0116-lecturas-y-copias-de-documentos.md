# 0116. Quién ha leído cada revisión y qué copias en papel hay

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Al aprobar un procedimiento nuevo no se sabía si la gente lo había leído. Y las hojas impresas se quedaban en el taller cuando el documento cambiaba: se trabajaba con la antigua.

## Decisión

- Se pide a unas personas que lean **una revisión**. Cada una dice que la ha leído; nadie lo puede decir por otra.
- **Con una revisión nueva se vuelve a pedir** a las mismas personas el día en que empieza a valer. Haber leído la anterior no cuenta.
- Leer no es saber hacer: no da ninguna competencia ni habilitación. Eso va en la formación de cada persona.
- Quién ha leído y quién no lo ve quien lleva los documentos. Los demás ven lo suyo.
- Lo leído no se quita. A quien todavía no lo ha leído se le puede dejar de pedir.
- Una copia en papel se numera y se apunta dónde está. Cuando su revisión deja de valer, se avisa al responsable para que la recoja.
- Lo que se imprime sin apuntar sale como copia no controlada, con el día en que se imprimió.
- Dos revisiones se comparan en el navegador: archivos por su huella y texto línea a línea.

## Consecuencias

- El programa no pone el sello dentro de los PDF: imprime una hoja que va delante.
- Si alguien imprime un PDF por su cuenta, no queda apuntado.
