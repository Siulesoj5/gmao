# 0160. Quién responde de cada máquina y números de serie repetidos

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

La ficha no decía quién mantiene la máquina ni quién responde de su uso. De una avería que no era urgente nadie en concreto se enteraba. Tampoco había dónde apuntar de quién es ni cómo se compró. Y la misma máquina se podía apuntar dos veces sin que nada avisara.

## Decisión

- La ficha dice quién la mantiene y quién responde de su uso. Son personas de la organización; las dos pueden faltar.
- A quien la mantiene le llega cada avería. A quien responde de su uso, las que la dejan parada. Si alguien ya recibe ese aviso por planificar o por tener la orden asignada, no le llega dos veces.
- La ficha dice también de quién es (de la empresa, alquilada, en leasing o cedida), cuándo se compró, a quién y cuánto costó. Lo que no se sabe se deja vacío. Lo que costó se puede restringir, como el valor de reposición.
- Dos máquinas del mismo fabricante con el mismo número de serie suelen ser la misma. No se prohíbe, pero hay que escribir por qué son dos. El motivo queda en la ficha y en el historial, y deja de salir en los datos por revisar. Vale también al cargar una hoja.
- Un programa de antes que guarda la ficha sin mandar estos datos no los borra.

## Consecuencias

- Migración 0319: columnas vacías e índices. Las fichas que ya había no cambian.
- Las que ya estaban repetidas se pueden seguir guardando mientras no se toque su número de serie. Siguen saliendo en los datos por revisar.
- Al copiar una organización a su entorno de prueba no se copian las personas.
