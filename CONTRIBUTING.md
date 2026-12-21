# Cómo contribuir

1. Crea una rama desde `main`.
2. Haz el cambio con sus pruebas en `gmao/tests/`. Si cambia una ruta de la API, cambia también
   `gmao/packages/contracts/` y ejecuta `npm run contracts:types`.
3. Comprueba que todo pasa: `cd gmao && npm run verify`.
4. Abre un PR con un título que siga Conventional Commits: `tipo(ámbito): descripción`, por ejemplo
   `feat(ordenes): pausar una orden con motivo`. Tipos: feat, fix, refactor, perf, docs, test, build, ci, chore, style,
   revert.

Normas del proyecto:

- Todo en español: interfaz, comentarios, documentación y nombres del dominio.
- Los cálculos mecánicos y de fiabilidad citan la norma o la fuente y llevan pruebas con valores calculados a mano.
- Una decisión de arquitectura lleva su ADR en `docs/ingenieria/adr/`.
- A la base de datos global no se envía ningún dato personal, texto libre ni número de serie.
