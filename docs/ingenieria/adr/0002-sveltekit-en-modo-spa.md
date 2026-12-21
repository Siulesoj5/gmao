# 0002. La pantalla es una SPA con SvelteKit

- Estado: Aceptada
- Fecha: 2026-12-14

## Contexto

La pantalla se usa en el ordenador de la oficina de mantenimiento y en el móvil al pie de la máquina (etiqueta QR).
Todos los datos están detrás de la sesión, así que no hay nada que indexar ni que renderizar en el servidor.

## Decisión

`apps/web` es SvelteKit con `adapter-static` en modo SPA (`ssr = false`, `fallback: index.html`). El Worker de
`apps/server` sirve los archivos compilados y responde la API en `/api/*`, en el mismo origen.

## Alternativas

- SvelteKit con servidor: dos procesos que desplegar y nada que ganar con datos que siempre son privados.
- React o Vue: válidos, pero Svelte 5 produce menos código y es más fácil de leer para quien no es programador.

## Consecuencias

Un solo despliegue y una sola cookie de sesión (mismo origen, sin CORS). La primera carga descarga la app entera,
que es pequeña.
