# Pruebas

Todas en `gmao/tests/`. `npm test` las ejecuta todas (Vitest, tres proyectos).

| Carpeta       | Proyecto | Qué prueba                                                                                                                                   |
| ------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `server/unit` | server   | Reglas sin base de datos: permisos, estados de una orden, parte de cierre, vencimiento de planes, indicadores y Pareto, credenciales, sesión |
| `server/api`  | server   | La app entera con una base de datos SQLite nueva en cada prueba: un recorrido por rol de cada funcionalidad                                  |
| `contracts`   | repo     | El contrato es OpenAPI 3.1 válido, coincide ruta a ruta con el servidor y los tipos generados están al día                                   |
| `web`         | web      | Piezas de la pantalla con jsdom: sesión, formularios, menú según permisos, tema y gráfica de Pareto                                          |
| `scripts`     | repo     | Los scripts del repositorio                                                                                                                  |

## Reglas

- Cada cálculo de mantenimiento o de fiabilidad lleva su prueba con el valor calculado a mano en un comentario, y cita
  la norma o la fuente. Ejemplo: `tests/server/unit/indicadores.test.ts` (UNE-EN 13306 y UNE-EN 15341) y
  `tests/server/api/indicadores.test.ts` (un taller de ejemplo con MTBF = 400 / 3 = 133,3 h).
- Las pruebas de la API usan `createTestServer()` (`server/support/server.ts`): cada respuesta se valida contra el
  contrato, así que una prueba falla si el servidor devuelve algo que el contrato no dice.
- Para crear datos: `s.persona({ rol: 'tecnico' })` y `s.maquina({ clase: 'TOR' })`.
