# 0024. Los archivos llevan huella y los PDF sospechosos se retienen

- Estado: aceptada
- Fecha: 2026-12-28

## Contexto

Las fotos y los documentos de una orden o una máquina son pruebas de lo que se hizo. Hasta ahora se comprobaba que un
archivo fuera del tipo que dice ser, pero no se podía saber si había cambiado después de subirlo, se borraba sin dejar
rastro, el navegador lo servía durante una hora aunque la persona hubiera perdido el permiso, y un PDF con programas
dentro se abría como cualquier otro.

## Decisión

- De cada archivo se guarda su SHA-256 al subirlo y se comprueba cada vez que se abre. Si no coincide, no se entrega y
  queda anotado en el registro de actividad.
- El mismo archivo no se guarda dos veces en la misma orden o máquina.
- Un PDF que lleva programas, abre otros, trae archivos dentro o envía datos fuera (ISO 32000-1:2008, 12.6.4, 7.11.4 y
  12.7.8) se guarda pero queda **retenido**: nadie lo abre. Lo mismo si está cifrado o no se puede comprobar. Lo libera,
  con un motivo, quien gestiona la máquina o planifica la orden.
- El navegador guarda el archivo, pero pregunta al servidor cada vez que se abre (`no-cache` y `ETag`).
- Se anota quién retiene, libera y borra, con la huella de lo borrado. Con la orden cerrada, solo borra sus archivos
  quien planifica.
- Lo que se subió antes se comprueba la primera vez que se abre.

## Alternativas descartadas

- **Un antivirus.** No hay ninguno que quepa en el servidor de la aplicación, y mandar los archivos a un servicio externo
  sacaría de la empresa documentos suyos. Si algún día se contrata, su respuesta entra en la misma columna `retenido`.
- **Rechazar el PDF.** Los manuales de fabricante llevan a veces formularios o archivos dentro: hace falta poder aceptarlos.
- **Enlaces de descarga que caducan.** Cada descarga ya pide la sesión y comprueba el permiso, así que un enlace copiado
  no sirve a otra persona.

## Consecuencias

- El control reduce el riesgo, pero **no detecta virus**: un archivo sin retener no está certificado como limpio.
- La huella demuestra que el archivo es el que se subió, no que lo que cuenta sea cierto. Quien pueda escribir en la base
  de datos puede cambiar las dos cosas; para eso están las copias de seguridad.
- Abrir un archivo cuesta calcular su huella (como mucho 1,5 MB).
