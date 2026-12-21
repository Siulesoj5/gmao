# 0005. Las pruebas viven en `tests/`, fuera del código

- Estado: Aceptada
- Fecha: 2026-12-14

## Contexto

Los cálculos de mantenimiento y de fiabilidad tienen que estar comprobados con valores calculados a mano, y quien
evalúe el proyecto tiene que encontrarlos fácilmente.

## Decisión

Todas las pruebas están en `tests/`, una subcarpeta por parte: `server/unit` (reglas sin base de datos),
`server/api` (la app entera con una base de datos nueva por prueba), `contracts`, `web` y `scripts`. Vitest las
ejecuta en tres proyectos (`server`, `web`, `repo`). Ver `docs/ingenieria/pruebas.md`.

## Alternativas

- Pruebas junto a cada archivo: se mezclan con el código y ensucian la estructura de carpetas.

## Consecuencias

Las rutas de importación de las pruebas son relativas a `apps/`. Un cálculo nuevo no se acepta sin su prueba con el
valor calculado a mano en un comentario.
