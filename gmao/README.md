# GMAO

Aplicación web que instala cada taller o empresa. Todo se maneja desde el navegador, en el ordenador o en el móvil.

## Qué hace ya

- Personas con cinco roles (administrador, responsable de mantenimiento, técnico, operador de máquina y solo
  consulta) y especialidades. Cada uno ve y puede hacer lo suyo. Ver `docs/ingenieria/roles.md`.
- Máquinas con su clase de equipo, criticidad y contador de horas de uso.
- Avisos de avería y órdenes de trabajo con su ciclo de vida completo e historial.
- Parte de cierre obligatorio, clasificado con la taxonomía de fallos (elemento, modo, mecanismo, causa y detección),
  validado por el responsable.
- Planes preventivos por calendario o por horas de uso, que generan sus órdenes solos cada hora.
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
