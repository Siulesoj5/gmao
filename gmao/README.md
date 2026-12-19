# GMAO

Aplicación web que instala cada taller o empresa. Todo se maneja desde el navegador, en el ordenador o en el móvil.

## Qué hace ya

- Personas con cinco roles (administrador, responsable de mantenimiento, técnico, operador de máquina y solo
  consulta), especialidad, teléfono, puesto, coste por hora y contraseña temporal. Ver `docs/ingenieria/roles.md`.
- Tablas maestras editables por el administrador: ubicaciones en árbol (se eligen de un desplegable, sin duplicados),
  almacenes, especialidades, familias de repuesto, magnitudes de medida y la codificación de averías (ISO 14224:2016).
- Máquinas con ubicación, clase de equipo, criticidad, número de serie, puesta en servicio, garantía, proveedor,
  valor de reposición, contador de horas, puntos de medida y repuestos.
- Avisos de avería y órdenes de trabajo con su ciclo de vida completo e historial, y modalidad de la UNE-EN
  13306:2018 (correctivo inmediato o diferido; preventivo sistemático, condicional o predictivo).
- Parte de cierre obligatorio, clasificado con la codificación de averías, validado por el responsable; repuestos
  sacados del almacén, otros materiales y trabajo de proveedores.
- Correctivo: averías abiertas por urgencia, cifras del año y averías que se repiten. Historial de averías con
  filtros, MTBF, MTTR y exportación a CSV.
- Preventivo sistemático (por calendario o por horas de uso) y basado en la condición: puntos de medida con
  umbrales de alerta y alarma, y predictivo por tendencia. Las órdenes se generan solas cada hora.
- Almacén: repuestos con existencias por almacén, precio medio ponderado, punto de pedido, pedidos a proveedores,
  recepciones parciales, entradas e inventario.
- Proveedores con sus estadísticas: compras, plazo real, entregas a tiempo, incidencias y trabajos en órdenes.
- Ficha rápida de cada máquina para su etiqueta QR: avisar de una avería o apuntar horas desde el móvil.
- Indicadores (MTBF, MTTR, disponibilidad, proporción de preventivo) y diagrama de Pareto por máquina, clase, elemento,
  modo, mecanismo o causa, en número de averías, horas de parada o coste.
- Tema claro y oscuro, y enlace «Código fuente» (AGPL).

## Previsto

- Preventivo por vida consumida (ISO 281, ISO 3408).
- Gráficas de fiabilidad: Weibull, Crow-AMSAA y diagrama de dispersión de averías.
- Envío anónimo a la base de datos global, opcional.
- Generar e imprimir las etiquetas QR.

## Desarrollo

```sh
npm install
npx wrangler d1 migrations apply gmao --local -c apps/server/wrangler.toml
npm run dev       # servidor en :8787, pantalla en :5173
npm run verify    # lint, formato, contrato, tipos y pruebas
node scripts/datos-sinteticos/generar.mjs   # base de datos de prueba con varios cursos de historia
```

Los datos sintéticos, sus fuentes y cómo cargarlos: `docs/datos-sinteticos.md`.

Arquitectura, pruebas y decisiones: `docs/ingenieria/`.
