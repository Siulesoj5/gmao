# 0064. Versión instalada, compatibilidad, notas de publicación y retirada planificada

- Estado: Aceptada
- Fecha: 2026-12-30

## Contexto

La API ya tenía número de versión ([0047](0047-api-versionada-y-barrido-de-permisos.md)) y cada conector el suyo, pero no había forma de
saber qué versión del programa estaba instalada, si a la base de datos le faltaba alguna migración ni qué había
cambiado. Tampoco había manera de retirar algo de la API sin romper a quien lo usaba.

## Decisión

- **Versión de la plataforma** con versionado semántico 2.0.0: la de `package.json`, repetida en
  `features/version/domain/version.ts` (una prueba comprueba que coinciden).
- **Notas de publicación** (`PUBLICACIONES`) junto al código: versión, fecha, clase de cambio (correctiva, seguridad,
  evolutiva, adaptativa, perfectiva o de emergencia), resumen y cambios. La primera es la instalada; una prueba
  comprueba que van de la más nueva a la más vieja.
- **Compatibilidad del esquema.** El código lleva la lista de migraciones que espera (`MIGRACIONES`, comprobada contra
  `migrations/` por una prueba) y la compara con las aplicadas (`d1_migrations`): al día, faltan (hay que aplicarlas
  antes de desplegar) o desconocidas (la base es más nueva que el código).
- `GET /api/version`: lo ve cualquiera que haya entrado; el estado del esquema, solo quien gestiona los ajustes. La
  página «Versión y novedades» lo enseña.
- **Retirada planificada.** Lo que se retira va en `OBSOLESCENCIAS` con su fecha de inicio, su fecha de retirada y lo
  que lo sustituye. Mientras dura la transición, cada respuesta lleva `Deprecation` (RFC 9745), `Sunset` (RFC 8594) y
  `Link` con `rel="successor-version"`; al llegar la fecha responde 410 con lo que hay que usar. Nada se retira sin
  aviso ni se pierde en silencio.

## Alternativas descartadas

- **Notas en un archivo aparte.** Se desalinean con el código; aquí una prueba lo impide.
- **Leer la versión de `package.json` en el servidor.** Funcionaría, pero la constante deja claro qué se publica y la
  prueba evita que se olvide.

## Consecuencias

- Cada migración nueva se añade también a `MIGRACIONES`; si no, falla una prueba.
- Al publicar una versión: subir la de `package.json` y la constante, y añadir sus notas.
