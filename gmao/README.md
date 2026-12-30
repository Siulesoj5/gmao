# GMAO

Aplicación web que instala cada taller o empresa. Todo se maneja desde el navegador, en el ordenador o en el móvil.

## Qué hace ya

- Varias organizaciones en una instalación (grupo, empresa, planta, taller…) en árbol, con sus datos aislados, siete
  estados (alta, prueba, activa, suspendida, baja, archivada, eliminada), módulos que se activan por organización y
  ajustes heredados de la organización de arriba. Ver `docs/ingenieria/adr/0012-varias-organizaciones-en-una-instalacion.md`.
- Varios administradores, cada uno con su alcance; permisos propios de cada persona (los económicos aparte de los
  técnicos) y límite de máquinas por persona. Auditoría de lo que se hace en administración.
- Acceso de soporte solo cuando un administrador lo autoriza, por un tiempo, en solo lectura y auditado.
- Administración de la plataforma sin acceso a los datos de mantenimiento; catálogos comunes y ajustes generales solo
  desde la organización central, y nada común se cambia desde un entorno de prueba.
- Permisos prohibidos que prevalecen, permisos temporales con motivo y simulación de permisos que explica de dónde sale
  cada uno. Ajustes y módulos obligatorios para las organizaciones de debajo, módulos con sus dependencias, motivo en
  los cambios de estado excepcionales, responsable para empezar a usar una organización y aviso si dos personas la
  editan a la vez. Ver `docs/ingenieria/adr/0013-fundamentos-de-la-administracion.md`.
- Auditoría inalterable con filtros: quién, qué, sobre qué, resultado, motivo y entorno, también entradas, fallos e
  intentos denegados. Aprobación del gasto externo por alguien distinto de quien puso el presupuesto, y por dos
  personas por encima de un umbral.
- Una persona puede trabajar en varias organizaciones, con un rol y una ficha profesional en cada una; sus permisos
  propios valen donde se pusieron. Invitaciones que caducan, personal externo con fecha de fin y responsable, cuentas
  técnicas para integraciones con credencial que se rota, delegaciones temporales que se revalidan en cada petición,
  cuentas suspendidas o bloqueadas, baja controlada que conserva el historial y preferencias personales. Ver
  `docs/ingenieria/adr/0014-identidad-relaciones-y-cuentas.md`.
- Entornos de prueba: copias de una organización real a las que se pasan sus datos, nunca al revés.
- Panel de control: órdenes por tipo y por ejecución, atrasadas, máquinas paradas, gastos por aprobar, stock bajo,
  sugerencias nuevas, caducidades próximas y coste del mes.
- Buzón de sugerencias (también anónimas, si la organización lo permite); una sugerencia aceptada se convierte en una
  orden de mejora.
- Datos de demostración opcionales al crear la primera cuenta.
- Personas con seis roles (administrador, responsable de mantenimiento, técnico, operador de máquina, solo consulta y
  soporte), especialidad, teléfono, puesto, coste por hora y contraseña temporal. Ver `docs/ingenieria/roles.md`.
- Tablas maestras comunes editables por el administrador: ubicaciones en árbol (se eligen de un desplegable, sin
  duplicados), almacenes, especialidades, familias de repuesto, magnitudes de medida, monedas, centros de coste,
  motivos de externalización, tipos de habilitación, niveles de organización y la codificación de averías
  (ISO 14224:2016).
- Todos los datos del programa se ven, se buscan y se exportan desde Maestros, según los permisos de cada persona, y
  cada fila abre su ficha. Ver `docs/ingenieria/adr/0015-todos-los-datos-desde-maestros.md`.
- Modelos de máquina con sus datos técnicos, repuestos y planes: una máquina nueva empieza con los de su modelo. Piezas
  montadas en cada máquina, con las horas que lleva o que duró cada una, y tipo de reparación en cada avería.
- Datos técnicos de rodamientos y husillos de bolas (ISO 281 e ISO 3408) con las frecuencias de defecto del rodamiento.
  Ver `docs/ingenieria/adr/0016-modelos-y-componentes.md`.
- Máquinas en árbol (un equipo dentro de otro) con centro de coste, y habilitaciones que pide cada máquina: una orden
  no se asigna a quien no las tiene o las tiene caducadas.
- Documentos con revisiones: se preparan, se aprueban y se retiran, y cada máquina enseña los que valen para ella.
- Datos técnicos según la clase de máquina, lista de piezas con su posición y su función, e inventario físico con las
  etiquetas QR para comprobar qué máquinas hay y dónde.
- Máquinas con ubicación, clase de equipo, criticidad, número de serie, puesta en servicio, garantía, proveedor,
  valor de reposición, contador de horas, puntos de medida y repuestos.
- Avisos de avería y órdenes de trabajo con su ciclo de vida completo e historial, y modalidad de la UNE-EN
  13306:2018 (correctivo inmediato o diferido; preventivo sistemático, condicional o predictivo).
- Parte de cierre obligatorio, clasificado con la codificación de averías, validado por el responsable; repuestos
  sacados del almacén, otros materiales y trabajo de proveedores.
- Correctivo: averías abiertas por urgencia, cifras del año y averías que se repiten. Historial de averías con
  filtros, MTBF, MTTR, gráficos de las horas de uso entre averías y del acumulado, y exportación a CSV.
- Preventivo sistemático (por calendario o por horas de uso) y basado en la condición: puntos de medida con
  umbrales de alerta y alarma, y predictivo por tendencia. Las órdenes se generan solas cada hora.
- Almacén: repuestos, consumibles, herramientas e instrumentos (con su próxima calibración) en un mismo catálogo, con
  existencias por almacén (propio, en consigna o de terceros), precio medio ponderado, stock crítico y stock de
  seguridad por separado, stock de seguridad sugerido, punto de pedido, reservas para una orden, pedidos a
  proveedores, recepciones parciales, entradas e inventario.
- Órdenes internas, externas o mixtas, con motivo de externalización, proveedor homologado y presupuesto; el gasto lo
  aprueba quien tiene el permiso económico antes de empezar.
- Proveedores con su homologación (alcance y caducidad) y sus estadísticas: compras, plazo real, entregas a tiempo,
  incidencias y trabajos en órdenes.
- Ficha rápida de cada máquina para su etiqueta QR: avisar de una avería o apuntar horas desde el móvil.
- Indicadores (MTBF, MTTR, disponibilidad, proporción de preventivo) y diagrama de Pareto por máquina, clase, elemento,
  modo, mecanismo o causa, en número de averías, horas de parada o coste.
- Plan semanal: cartera de trabajo en semanas del equipo, órdenes por programar (se eligen o se arrastran a una
  persona y un día), carga de cada persona según sus horas a la semana y ventanas de parada de producción.
- Gamas de trabajo reutilizables (tareas, medidas con tolerancia, repuestos y horas): la orden trae su checklist y
  reserva los repuestos. Partes de horas de varias personas por orden.
- Seguridad: riesgos, pasos de consignación y EPI de cada máquina, confirmación al empezar y permiso de trabajo
  (Ley 31/1995, RD 614/2001, RD 1215/1997).
- Inspecciones obligatorias (baja tensión, contra incendios, aparatos a presión…) con su caducidad y resultado.
- Rondas de medida: varios puntos seguidos, en orden, desde el móvil.
- Causa raíz (5 porqués o espina de pescado) con acciones de mejora, responsable, plazo y eficacia; propone analizar
  las averías que se repiten.
- Costes por mano de obra, repuestos, materiales y servicios externos frente al presupuesto, por mes, tipo y máquina.
- Producción por turno y OEE (ISO 22400-2:2014). Informe mensual para imprimir o guardar en PDF.
- Mensajes y preguntas a quien avisa de una avería, notas internas y avisos repetidos que se unen. Cada orden guarda por
  qué se paró, con qué revisión de los documentos se hizo y qué orden termina lo pendiente.
- Avisos dentro del programa (campana) y en el navegador; fotos y PDF en órdenes y máquinas, también
  arrastrándolos desde el ordenador.
- Carga de máquinas y repuestos desde Excel (.xlsx o CSV), validando todo antes de crear nada.
- Búsqueda general con Ctrl+K (⌘K en Mac) o desde la cabecera: máquinas, órdenes por su número, repuestos, pedidos,
  proveedores, planes, personas, documentos… y también pantallas y acciones. Cada persona encuentra solo lo que puede
  abrir. Antes de escribir recomienda lo reciente, sus órdenes, lo urgente y las máquinas paradas.
- Aviso con «Deshacer» durante unos segundos al cambiar algo.
- Tema claro y oscuro, menú plegable en el móvil, y enlace «Código fuente» (AGPL).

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
npm run copia     # copias de seguridad (ver docs/ingenieria/despliegue.md)
node scripts/datos-sinteticos/generar.mjs   # base de datos de prueba con varios cursos de historia
node scripts/datos-sinteticos/almacen.mjs   # lo mismo, con el almacén: artículos, pedidos y movimientos
node scripts/datos-sinteticos/apartados.mjs --base …   # y todo lo demás: gamas, medidas, producción, presupuestos
```

Los datos sintéticos, sus fuentes y cómo cargarlos: `docs/datos-sinteticos.md`.

Arquitectura, pruebas y decisiones: `docs/ingenieria/`.
