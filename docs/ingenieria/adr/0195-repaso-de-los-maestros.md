# 0195. Ver qué hay que repasar en los datos maestros

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Cada tabla maestra avisaba de sus repetidos, pero había que entrar en las veinticuatro, una a una. Nadie lo hacía y las listas se iban llenando de códigos parecidos, a medias o que nadie usa.

## Decisión

- Una página, «Por repasar», junta lo de todas las tablas, los repuestos y los proveedores: lo que espera validación, lo que parece repetido, lo que está a medias, lo retirado que sigue puesto en algún sitio y los cambios de nombre que no se aceptaron en el último año. Cada cosa lleva a donde se arregla.
- Lo que nunca se ha usado va aparte y plegado. Muchos códigos vienen con el programa y es normal no haberlos gastado.
- Usa las mismas reglas que ya avisan al dar de alta. No hay una segunda manera de decidir qué está repetido.
- No cambia nada sola: todo lo decide una persona.

## Consecuencias

- Se calcula al abrirla, sin guardar nada. De cada cosa se ven los veinte primeros.
- Un código retirado puede seguir puesto en órdenes ya cerradas. Ahí está bien: no se cambia el pasado.
