# 0003. El servidor es Hono en Cloudflare Workers, con D1

- Estado: Aceptada
- Fecha: 2026-12-14

## Contexto

Un taller pequeño o un centro de formación no tiene quien mantenga un servidor. El GMAO tiene que poder instalarse
gratis y sin administrar máquinas, y los datos son relacionales (máquinas, órdenes, taxonomía).

## Decisión

`apps/server` es una app de Hono que corre en Cloudflare Workers, con la base de datos en D1 (SQLite). El esquema
está en `apps/server/migrations/`, numerado. Una tarea programada cada hora genera las órdenes preventivas.

## Alternativas

- Node con PostgreSQL en un VPS: más flexible, pero hay que mantener el sistema operativo y las copias.
- Una hoja de cálculo compartida: sin permisos por rol ni integridad de datos.

## Consecuencias

El plan gratuito de Cloudflare basta para un taller. Hono no depende de Cloudflare, así que se puede llevar a Node si
hiciera falta. Las pruebas usan la misma app con SQLite de Node (`tests/server/support/d1.ts`), así que la base de
datos de las pruebas es la de verdad.
