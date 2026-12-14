# 0004. Un contrato OpenAPI entre pantalla y servidor

- Estado: Aceptada
- Fecha: 2026-12-14

## Contexto

La pantalla y el servidor cambian a la vez. Si no hay un acuerdo escrito, un campo renombrado en el servidor rompe la
pantalla sin que nadie lo note hasta que alguien lo usa.

## Decisión

`packages/contracts/` describe cada ruta en OpenAPI 3.1, un archivo por funcionalidad. De ahí se generan los tipos de
TypeScript (`npm run contracts:types`) que usan el servidor (`reply<'operationId'>`) y la pantalla (`api(...)`).
Las pruebas comprueban que:

- el servidor y el contrato tienen exactamente las mismas rutas;
- cada respuesta de cada prueba de la API cumple su esquema;
- los tipos generados están al día.

## Alternativas

- Tipos compartidos a mano: no se puede validar una respuesta real contra ellos.
- tRPC: ata la API a TypeScript y no deja una descripción que pueda leer otra herramienta.

## Consecuencias

Cambiar una ruta obliga a cambiar el contrato, y el CI lo comprueba. El contrato sirve de documentación de la API.
