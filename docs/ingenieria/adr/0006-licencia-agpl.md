# 0006. Licencia AGPL-3.0 y enlace «Código fuente»

- Estado: Aceptada
- Fecha: 2026-12-14

## Contexto

El GMAO se usa por la red: quien lo usa no recibe una copia del programa. Con una licencia GPL normal, una empresa
podría modificarlo y ofrecerlo como servicio sin compartir las mejoras.

## Decisión

El código es AGPL-3.0. La pantalla enseña un enlace «Código fuente» (pie de página) cuando el administrador ha puesto
la dirección en Configuración (`/api/acerca` lo devuelve sin sesión).

## Alternativas

- MIT: permite cerrar el código; las mejoras de los talleres no volverían al proyecto.
- GPL-3.0: no cubre el uso por la red.

## Consecuencias

Quien modifique el programa y lo ofrezca a otros tiene que publicar sus cambios. La taxonomía (CC BY 4.0) y la base de
datos global (ODbL) llevan sus propias licencias.
