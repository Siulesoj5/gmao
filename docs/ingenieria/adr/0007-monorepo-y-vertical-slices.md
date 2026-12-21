# 0007. Monorepo y una carpeta por funcionalidad

- Estado: Aceptada
- Fecha: 2026-12-14

## Contexto

El GMAO tiene pantalla, servidor y contrato, y crecerá con el motor de fiabilidad. Hay que poder encontrar todo lo de
una funcionalidad (por ejemplo, las órdenes de trabajo) sin recorrer diez carpetas.

## Decisión

`gmao/` es un monorepo de npm (`apps/server`, `apps/web`, `packages/contracts`). Dentro del servidor, cada
funcionalidad es una carpeta `features/<nombre>/` con tres capas:

- `domain/`: reglas puras, sin base de datos ni HTTP (estados de una orden, cálculo de indicadores…). Se prueban solas.
- `infra/`: consultas a la base de datos (`d1-repo.ts`) y rutas HTTP (`http.ts`).
- `shared/`: lo común (errores, sesión, permisos, contrato), fuera de las funcionalidades.

La pantalla sigue la misma idea en `src/lib/features/<nombre>/`.

## Alternativas

- Carpetas por capa (`controllers/`, `models/`…): lo de una funcionalidad queda repartido.
- Un repositorio por parte: cambiar una ruta obligaría a tres PR.

## Consecuencias

Un cambio de una funcionalidad toca una carpeta (y su contrato y sus pruebas). Las reglas de mantenimiento, que es lo
que se evalúa, quedan separadas del código de infraestructura.
