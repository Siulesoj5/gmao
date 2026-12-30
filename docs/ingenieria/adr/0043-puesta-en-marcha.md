# 0043. Puesta en marcha de una organización

- Estado: Aceptada
- Fecha: 2026-12-30

## Contexto

Una organización nueva empieza «en alta» y solo pasaba a prueba o a activa si tenía una persona responsable y la de
arriba estaba en uso. Quien la daba de alta no veía en ningún sitio qué faltaba hasta que el cambio de estado se
negaba. Tampoco se miraba el derecho de uso: se podía activar una organización cuyo derecho había caducado.

## Decisión

- **Una lista de pasos con su estado.** `GET /api/organizaciones/{id}/puesta-en-marcha` da los pasos, si cada uno es
  obligatorio o recomendado, si está hecho, cómo está en palabras de la persona y dónde se hace. Añade un estado de
  preparación: «incompleta» si falta algo obligatorio, «usable» si solo falta algo recomendado y «lista» si no falta
  nada, con los pasos hechos y su porcentaje redondeado hacia abajo (no se dice 100 % si falta un paso).
- **Obligatorios:** una persona responsable activa, la organización de arriba en uso (si la hay) y un derecho de uso
  que deje trabajar (vigente, en gracia o sin ninguno puesto; no caducado, por empezar ni suspendido).
  **Recomendados:** módulos y ajustes propios (o una plantilla aplicada), alguna persona o invitación y alguna
  ubicación.
- **Una sola regla.** Lo obligatorio sale de la misma función (`pasosObligatorios`) que comprueba el paso de «en alta»
  a prueba o activa. Lo que dice la puesta en marcha y lo que niega el cambio de estado no pueden ir por separado.
- **En la ficha.** Al abrir una organización en alta se abre su apartado «Puesta en marcha». Cada paso pendiente lleva
  a su apartado (datos, módulos y ajustes, con sus plantillas, derecho de uso) o, para personas y ubicaciones, entra en
  la organización y abre la pantalla de siempre. Los botones para empezar a usarla siguen desactivados mientras falte
  algo obligatorio.

## Alternativas

- **Un asistente de pantallas nuevas.** Repetiría formularios que ya existen y tienen sus comprobaciones. Se prefiere
  llevar a cada una.
- **Hacer obligatorio todo.** Una organización pequeña puede empezar sin ubicaciones ni configuración propia, así que
  esos pasos se recomiendan sin frenar.

## Consecuencias

- Un requisito nuevo para activar una organización se añade a `pasosObligatorios` y sale solo en la puesta en marcha.
- Activar una organización con el derecho de uso caducado, que antes se dejaba, ahora se niega con el motivo.
