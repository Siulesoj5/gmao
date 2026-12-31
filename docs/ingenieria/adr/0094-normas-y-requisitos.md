# 0094. Una versión nueva de una ley no vale hasta que alguien la aprueba, y el programa no busca los cambios

- Estado: aceptada
- Fecha: 2026-12-31

## Contexto

Las normas eran un texto suelto en las listas de habilitaciones y de inspecciones. No se sabía qué edición se aplicaba, cuándo se había mirado ni
qué había que revisar al cambiar.

## Decisión

- Un registro por organización de **leyes, normas y requisitos** de clientes, del fabricante o propios. Los datos que no cambian van en la ficha y
  los demás, en cada **versión**: edición, enlace, apartados, qué cambia, qué hay que hacer y desde cuándo.
- Vale la versión **aprobada que ha empezado más tarde**. Solo puede haber una sin aprobar. Lo aprobado no se cambia: se prepara otra.
- Para aprobar hay que haber escrito **qué hay que hacer**, aunque sea nada, y se aprueba exactamente lo que se ha leído. Si es una **ley**, no la
  aprueba quien la ha preparado.
- Se elige **a qué afecta** y el programa enseña lo que sale de ello: máquinas, planes, documentos y cuántas personas tienen cada carné.
- El programa **no busca los cambios ni activa nada por su cuenta**. Avisa cuando toca mirarla, y se apunta quién lo hizo y qué vio.
- Dejar de aplicarla no la borra.

## Alternativas descartadas

- **Leer el BOE automáticamente.** Saber si un cambio toca a la empresa necesita a una persona, y un fallo en la lectura daría una seguridad falsa.
- **Traer una lista de normas ya puesta.** Envejece sin que nadie lo note y puede no ser la que toca.
- **Guardarlas como documentos.** Un documento es un archivo con revisiones propias; aquí importa qué hay que hacer y a qué afecta.

## Consecuencias

- Migración 0158: cuatro tablas y un índice en `planes`.
- El texto de «Norma» de las listas se queda como estaba.
