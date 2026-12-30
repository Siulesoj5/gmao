# 0025. Copias de seguridad cifradas, fuera de Cloudflare y comprobadas

- Estado: aceptada
- Fecha: 2026-12-28

## Contexto

Todo lo del taller está en una sola base de datos D1, también las fotos y los documentos. Cloudflare guarda la historia
de la base de datos (Time Travel: 7 días en el plan gratuito, 30 en el de pago) y permite volver a cualquier minuto, pero
esa historia está en la misma cuenta: quien pierda la cuenta, o borre la base de datos, lo pierde todo.

## Decisión

Dos niveles, cada uno para una cosa:

1. **Time Travel**, para un error reciente (una migración que falla, un borrado). No hay que hacer nada y se pierden, como
   mucho, minutos.
2. **Copia propia** con `npm run copia`, para lo que Time Travel no cubre. Lleva la base de datos entera, y con ella la
   configuración, los archivos y las migraciones aplicadas. Se cifra con AES-256-GCM y una clave que no está en Cloudflare
   ni en el repositorio, y se guarda fuera de la cuenta.

Una copia solo vale si se puede restaurar:

- Al hacerla se monta en memoria y se comprueban la base de datos, las relaciones y la huella de cada archivo
  ([ADR 0024](0024-archivos-protegidos.md)). El manifiesto guarda las filas y la huella de cada tabla.
- Solo se restaura en una base de datos **vacía**: así no se mezclan dos instalaciones ni se pisa lo que hubiera.
- Después de restaurar se vuelve a leer el destino y se compara tabla a tabla con la copia.
- En lo restaurado no queda ninguna sesión abierta y las credenciales de las integraciones están revocadas.
- Cada copia, comprobación y restauración se apunta en `registro.jsonl` con lo que ha tardado y lo vieja que era la copia.

## Alternativas descartadas

- **Copias dentro de Cloudflare (R2).** Comparten la cuenta, que es justo lo que se quiere evitar.
- **Hacerlas con GitHub Actions.** El repositorio es público: los archivos de una ejecución los puede bajar cualquiera, y
  la clave de la base de datos de producción tendría que estar allí.
- **Restaurar el volcado de Wrangler tal cual.** Una foto grande es una sentencia de más de 100 kB y D1 no la admite: se
  escribe a trozos.

## Consecuencias

- La copia propia no se hace sola: hay que programarla en un equipo de la empresa o hacerla a mano. Lo que se perdería
  con ella es lo hecho desde la última.
- Mientras Cloudflare prepara el volcado, la base de datos no atiende otras peticiones: mejor fuera de horas.
- Quien pierda `CLAVE_COPIAS` no puede abrir sus copias.
- Se restaura la instalación entera. Una organización suelta solo en pruebas: ver
  [0063](0063-restaurar-una-organizacion.md).
- El aviso cuando una copia falla y la separación entre copias de pruebas y de producción están en
  [0061](0061-aviso-de-copias-y-entorno.md).
- El ensayo se ha hecho con bases de datos locales; falta medirlo con una de Cloudflare antes de dar por buenos los
  tiempos de recuperación.
