# Contrato de la API

OpenAPI 3.1, partido en un archivo por funcionalidad:

- `openapi.yaml`: índice, con la seguridad (cookie `gmao_sesion`) y la lista de rutas.
- `paths/<funcionalidad>.yaml`: las rutas de cada funcionalidad. La etiqueta (`tags`) es el nombre del archivo.
- `components/`: esquemas comunes (`Orden`, `Activo`, `Yo`…) y la respuesta de error.
- `generated/api.d.ts`: tipos de TypeScript generados. No se editan a mano: `npm run contracts:types`.

Al cambiar una ruta del servidor hay que cambiarla aquí; `tests/contracts` lo comprueba. Ver
`docs/ingenieria/adr/0004-contrato-openapi.md`.
