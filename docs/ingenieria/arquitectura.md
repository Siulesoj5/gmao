# Arquitectura del GMAO

## Piezas

```
navegador ──▶ Cloudflare Worker (apps/server)
                ├── /api/*  → Hono: sesión, permisos y rutas de cada funcionalidad → D1 (SQLite)
                ├── resto   → archivos de la pantalla (apps/web/build, SPA)
                └── cada hora → genera las órdenes preventivas que tocan
```

| Carpeta                   | Qué hay                                                                                                 |
| ------------------------- | ------------------------------------------------------------------------------------------------------- |
| `gmao/apps/server`        | API (Hono). `src/features/<funcionalidad>/{domain,infra}`, `src/shared`, `migrations/`                  |
| `gmao/apps/web`           | Pantalla (SvelteKit en modo SPA). `src/routes` (páginas), `src/lib/features` (piezas por funcionalidad) |
| `gmao/packages/contracts` | Contrato OpenAPI 3.1 y tipos generados                                                                  |
| `gmao/tests`              | Todas las pruebas (ver `pruebas.md`)                                                                    |
| `gmao/scripts`            | Generar los tipos del contrato y comprobar el título de los PR                                          |

Las decisiones y su porqué están en `adr/`.

## Funcionalidades del servidor

| Carpeta          | Rutas                                                                                                                                                                   | Qué hace                                                                                                                                                                                                                                            |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sesion`         | `/api/entrar`, `/api/salir`, `/api/primera-cuenta`, `/api/estado-inicial`, `/api/ver-como`, `/api/entrar/segundo-factor`, `/api/yo/segundo-factor`, `/api/yo/verificar` | Sesión con cookie, primer arranque, límite de intentos, «ver como», segundo factor y confirmación de operaciones sensibles (ADR 0020)                                                                                                               |
| `usuarios`       | `/api/yo`, `/api/usuarios`, `/api/asignables`, `/api/personas`                                                                                                          | Mi cuenta y mis permisos, gestión de personas, a quién se puede asignar, la ficha breve de una persona                                                                                                                                              |
| `ajustes`        | `/api/acerca`, `/api/ajustes`                                                                                                                                           | Nombre del taller, enlace al código fuente y si los códigos maestros nuevos los valida otra persona                                                                                                                                                 |
| `taxonomia`      | `/api/taxonomia`                                                                                                                                                        | Clases de equipo, subunidades y elementos; modos, mecanismos, causas y detección                                                                                                                                                                    |
| `activos`        | `/api/activos`                                                                                                                                                          | Máquinas, búsqueda por código (QR) y registro de horas de uso                                                                                                                                                                                       |
| `ordenes`        | `/api/ordenes`, `/api/urgencias`                                                                                                                                                          | Avisos y órdenes de trabajo, su ciclo de vida y el parte de cierre; avisos a medias y etiquetas ([ADR 0098](adr/0098-borradores-etiquetas-y-busquedas.md)); avisos de una hoja ([ADR 0100](adr/0100-avisos-de-una-hoja.md)); gasto y sobrantes del almacén ([ADR 0101](adr/0101-analisis-del-almacen.md)); presupuesto aprobado y meses cerrados ([ADR 0102](adr/0102-presupuesto-aprobado-y-meses-cerrados.md)); encargos que no caben en el presupuesto ([ADR 0108](adr/0108-encargos-que-no-caben-en-el-presupuesto.md)); unidades de obra en `/api/costes/unidades` ([ADR 0110](adr/0110-unidades-de-obra.md)) y presupuestos detallados de trabajos en `/api/costes/trabajos` ([ADR 0111](adr/0111-presupuestos-de-trabajos.md)); visitas de proveedores y aceptar su trabajo ([ADR 0103](adr/0103-visitas-y-recepcion-de-trabajos.md)); lo que trae y se lleva, y lo que hay entre manos en `/api/externos` ([ADR 0106](adr/0106-materiales-y-pendientes-de-proveedores.md)) |
| `posiciones` | `/api/posiciones` | Puestos de máquina: qué máquina hay y ha habido en cada uno, y los planes que se quedan ([ADR 0120](adr/0120-puestos-de-maquina.md)) |
| `preventivo`     | `/api/planes`                                                                                                                                                           | Planes por calendario o por horas de uso y generación de sus órdenes; lo que costarán los planes y probar otra frecuencia ([ADR 0109](adr/0109-coste-previsto-de-los-planes.md)); propuestas que alguien acepta ([ADR 0119](adr/0119-propuestas-del-preventivo-y-urgencias.md)) |
| `almacen`        | `/api/almacen`                                                                                                                                                          | Repuestos, almacenes, reservas, pedidos, revisiones, recuentos y lotes ([ADR 0058](adr/0058-lotes-y-series.md))                                                                                                                                     |
| `proveedores` | `/api/proveedores`, `/api/valoraciones`, `/api/papeles`, `/api/alcance`, `/api/externalizacion` | Empresas de fuera, sus cifras y su valoración, con los pesos de cada organización ([ADR 0074](adr/0074-valoracion-de-proveedores.md)); papeles para venir a trabajar ([ADR 0104](adr/0104-papeles-de-proveedores.md)); qué máquinas puede atender cada uno ([ADR 0105](adr/0105-alcance-de-proveedores.md)); si compensa encargarles trabajos ([ADR 0112](adr/0112-revisiones-de-externalizacion.md)) |
| `coberturas`     | `/api/coberturas`                                                                                                                                                       | Contratos de mantenimiento y garantías: qué máquinas cubren y hasta cuándo ([ADR 0050](adr/0050-contratos-y-garantias.md))                                                                                                                          |
| `servicios`      | `/api/ordenes/{id}/servicios`, `…/ofertas`, `…/tiempos-proveedor`, `…/reclamaciones`                                                                                    | Lo que se trata con el proveedor de una orden ([ADR 0052](adr/0052-servicios-del-proveedor.md))                                                                                                                                                     |
| `indicadores`    | `/api/indicadores`                                                                                                                                                      | MTBF, MTTR, disponibilidad, preventivo, Pareto, catálogo explicado, objetivos de cada organización y meses cerrados                                                                                                                                 |
| `informes` | `/api/informes` | Plantillas, informes con las cifras guardadas, comentarios, visto bueno y revisiones ([ADR 0123](adr/0123-informes.md)) |
| `organizaciones` | `/api/organizaciones`, `/api/organizacion-activa`                                                                                                                       | Árbol, estados, ajustes y módulos heredados u obligatorios con versiones, cambios aprobados o programados y plantillas, administradores, simulación de permisos, auditoría, entornos de prueba, puesta en marcha (ADR 0043) y cierre (ADR 0044)     |
| `consola`        | `/api/consola`                                                                                                                                                          | Consola de administración: las partes y acciones que puede usar cada persona, con resúmenes contados en su ámbito (ADR 0042)                                                                                                                        |
| `expedientes`    | `/api/expedientes`                                                                                                                                                      | Expedientes de soporte con plazos por prioridad, escalado y soluciones conocidas, y mantenimiento técnico de la plataforma (ADR 0066)                                                                                                               |
| `observabilidad` | `/api/observabilidad`                                                                                                                                                   | Métricas de las peticiones y de la instalación, umbrales configurables, alertas y alerta de prueba (ADR 0067)                                                                                                                                       |
| `continuidad`    | `/api/continuidad`                                                                                                                                                      | Plan de continuidad: servicios críticos con objetivos de recuperación y simulaciones registradas (ADR 0062)                                                                                                                                         |
| `copias`         | `/api/copias`                                                                                                                                                           | Lo que informa el programa de copias y el aviso si una falla o falta (ADR 0061)                                                                                                                                                                     |
| `version`        | `/api/version`, `/api/actualizaciones`                                                                                                                                  | Versión instalada, compatibilidad del esquema, conectores, notas de publicación, retirada con aviso (ADR 0064) y actualizaciones anunciadas con ventanas (ADR 0069)                                                                                 |
| `derechos`       | `/api/organizaciones/{id}/derechos`, `…/cuotas`, `…/consumo`                                                                                                            | Derechos de uso (modalidad, vigencia, módulos, versiones), cuotas con aviso y límite (también de almacenamiento), consumo medido y corregido                                                                                                        |
| `masivas`        | `/api/masivas`                                                                                                                                                          | Operaciones en bloque (suspender o reactivar personas, criticidad y traslado de máquinas): simuladas antes, cada ficha con su ruta de siempre y su resultado (ADR 0041)                                                                             |
| `maestros`       | `/api/maestros/{lista}`, `…/{codigo}/estado`, `…/consolidar`, `…/externos`, `…/importar`, `…/renombres`, `/api/maestros/unidades/conversion`                            | Tablas maestras con estados y validación por otra persona, cambios de nombre propuestos, códigos propios de una organización, duplicados, códigos de otros sistemas, nombres en otros idiomas, carga desde hoja y conversión de unidades (ADR 0019) |
| `roles`          | `/api/roles`                                                                                                                                                            | Roles propios de cada organización: plantilla y lo que añaden o quitan (ADR 0030)                                                                                                                                                                   |
| `restricciones`  | `/api/restricciones`, `/api/restricciones/mias`                                                                                                                         | Qué permiso hace falta para ver o cambiar un campo concreto, y dónde se aplica (ADR 0031)                                                                                                                                                           |
| `atencion`       | `/api/plazos-atencion`                                                                                                                                                  | Tabla de prioridades y plazos de las averías                                                                                                                                                                                                        |
| `ausencias`      | `/api/ausencias`                                                                                                                                                        | Quién no está unos días y quién le sustituye                                                                                                                                                                                                        |
| `actividades` | `/api/actividades` | Reuniones y otras tareas que no son de ninguna máquina; el plan descuenta sus horas |
| `turnos` | `/api/turnos` | Turnos de cada persona, cambios de un día, guardias, horas con las que se puede contar y turnos traídos de una hoja, descansos y llamadas de guardia ([ADR 0096](adr/0096-descansos-y-llamadas-de-guardia.md), [ADR 0086](adr/0086-turnos-y-horas-libres.md)) |
| `paradas` | `/api/paradas` | Paradas programadas: trabajos, qué va antes de qué, camino crítico y fechas acordadas ([ADR 0090](adr/0090-paradas-programadas.md)) |
| `plan` | `/api/plan` | Plan semanal, qué le falta a cada orden y semana acordada ([ADR 0091](adr/0091-semana-acordada.md)); borradores y reparto propuesto ([ADR 0099](adr/0099-planes-en-borrador.md)); cuándo llega el material ([ADR 0113](adr/0113-material-y-recuentos-en-la-planificacion.md)) |
| `competencias` | `/api/competencias` | Qué sabe hacer cada persona, qué se pide por perfil o máquina, y la formación ([ADR 0087](adr/0087-competencias-y-formacion.md)) |
| `entregas` | `/api/entregas` | Herramientas, EPI y aparatos que tiene cada persona y lo que le falta ([ADR 0085](adr/0085-entregas-a-personas.md), [ADR 0097](adr/0097-recuento-de-lo-entregado.md)) |
| `maletines` | `/api/maletines` | Herramientas, aparatos y material que van juntos, y lo que les falta ([ADR 0095](adr/0095-maletines-y-hojas-de-turnos.md)) |
| `calendario`     | `/api/calendario`                                                                                                                                                       | Horario del taller, festivos y días especiales de cada organización, y la cuenta de horas dentro de ese horario                                                                                                                                     |
| `tareas`         | `/api/tareas-automaticas`                                                                                                                                               | Registro de las tareas de cada hora, su estado y volver a ejecutarlas (ADR 0023)                                                                                                                                                                    |
| `emergencia`     | `/api/emergencia`, `/api/organizaciones/:id/emergencia`                                                                                                                 | Personas designadas, acceso de emergencia de 4 horas como máximo y su revisión (ADR 0022)                                                                                                                                                           |
| `soporte`        | `/api/soporte`                                                                                                                                                          | Peticiones de acceso de soporte (y de la plataforma), su autorización por tiempo y su revocación                                                                                                                                                    |
| `calidad`        | `/api/calidad`, `/api/no-conformidades`, `/api/auditorias-calidad`, `/api/controles`, `/api/estudios`                                                                                                                      | Lo que no sale como debe, qué se hace con ello y si se evita ([ADR 0053](adr/0053-no-conformidades.md)); auditorías y lo que sale de ellas ([ADR 0071](adr/0071-auditorias.md)); controles de los trabajos y de lo que llega ([ADR 0072](adr/0072-controles.md)); gráficos de control y capacidad ([ADR 0073](adr/0073-estudios-de-proceso.md)); fotos, certificados y medidas desde una hoja ([ADR 0080](adr/0080-pruebas-de-calidad.md))                                                                     |
| `mejora` | `/api/analisis`, `/api/acciones`, `/api/proyectos` | Causa raíz, acciones y proyectos de mejora con su objetivo y sus fases ([ADR 0075](adr/0075-proyectos-de-mejora.md), [ADR 0084](adr/0084-firmas-y-entregas.md)) |
| `amfe` | `/api/amfes` | Lo que puede fallar, su puntuación y lo que se decide ([ADR 0077](adr/0077-amfe.md)) |
| `autoevaluacion` | `/api/autoevaluaciones` | Autoevaluación con un modelo de excelencia, y certificados y premios ([ADR 0078](adr/0078-autoevaluacion.md)) |
| `sistema-calidad` | `/api/sistema-calidad` | Qué abarca el sistema de calidad, sus procesos, lo que hay que cumplir, los riesgos y oportunidades, los objetivos y la revisión por la dirección ([ADR 0081](adr/0081-sistema-de-calidad.md), [ADR 0082](adr/0082-objetivos-y-revision.md)) |
| `diagnosticos` | `/api/diagnosticos` | Informes de especialistas (vibraciones, termografías, aceites) y qué se decide con ellos ([ADR 0128](adr/0128-informes-de-especialistas.md)) |
| `instrumentos`   | `/api/instrumentos`                                                                                                                                                     | Aparatos de medida: calibraciones, si se puede medir con ellos, medidas en duda y estudios para fiarse de lo que miden ([ADR 0054](adr/0054-aparatos-de-medida.md), [ADR 0083](adr/0083-fiarse-de-las-medidas.md))                                                                                                                       |
| `sugerencias`    | `/api/sugerencias`                                                                                                                                                      | Buzón de sugerencias y su paso a orden de mejora                                                                                                                                                                                                    |
| `panel`          | `/api/panel`                                                                                                                                                            | Panel de control con las cifras de la organización activa                                                                                                                                                                                           |
| `inicio`         | `/api/mi-panel`, `/api/paneles`                                                                                                                                         | Qué sale en «Mi resumen»: el panel de la organización y los de cada persona ([ADR 0118](adr/0118-panel-a-medida.md))                                                                                                                                |
| `busqueda`       | `/api/busqueda`                                                                                                                                                         | Búsqueda general (Ctrl+K) en lo que cada persona puede ver, y recomendaciones antes de escribir; búsquedas guardadas en `/api/busquedas-guardadas` ([ADR 0098](adr/0098-borradores-etiquetas-y-busquedas.md)) |
| `habilitaciones` | `/api/habilitaciones`                                                                                                                                                   | Títulos y carnés de cada persona, y los que pide cada máquina                                                                                                                                                                                        |
| `normas` | `/api/normas` | Leyes, normas y requisitos con sus versiones, a qué afectan y cuándo se miran |

## Seguridad

- Contraseñas con PBKDF2-SHA256 (100 000 iteraciones) y sal por persona.
- Sesión en cookie `HttpOnly`, `SameSite=Lax`; en la base de datos solo se guarda el resumen SHA-256 del token.
- Tras 5 intentos fallidos con un email (o 30 desde una conexión) en 15 minutos, no se deja entrar durante 15 minutos.
- Quien recibe una contraseña inicial solo puede cambiarla hasta que lo haga.
- Lo que cambia datos tiene que venir del propio origen (protección CSRF) y hay cabeceras de seguridad en todo.
- Los permisos se comprueban en el servidor en cada ruta (ver `roles.md`), calculados para la organización activa:
  rol de su relación con ella (o con la de encima), permisos propios puestos allí, alcances de administración,
  delegaciones vigentes revalidadas y acceso de soporte autorizado.
- La persona (`usuarios`, con un `id` que no cambia) y su cuenta van aparte de sus relaciones con las organizaciones
  (`relaciones`, con el rol y la ficha profesional de cada una). Una cuenta suspendida, bloqueada, de baja o caducada
  no entra, y las cuentas técnicas entran con credencial (`Authorization: Bearer`), no con contraseña (ADR 0014).
- Cada petición lleva la organización en la que se trabaja (cookie); los datos operativos se filtran siempre por ella
  (`filtroActivos`, `filtroOrg`). Un módulo apagado no responde y una organización suspendida, en baja o archivada
  no deja cambiar nada (ADR 0012).
- Lo que hacen la administración y el soporte, las entradas, los fallos, las salidas y los intentos denegados en la
  administración quedan en la tabla `auditoria`, que no se puede cambiar ni borrar (disparadores de la base de datos).
  Los apuntes nunca llevan contraseñas, tokens ni el email escrito al entrar (ADR 0013). Los cambios de máquinas,
  personas, organizaciones y códigos llevan lo de antes y lo de después de cada campo, y dos versiones se comparan
  (ADR 0040).
- Los catálogos comunes y los ajustes generales solo se cambian desde la organización central, y nada común se
  cambia desde un entorno de prueba (ADR 0013).
- Modo mantenimiento (`MAINTENANCE = "1"`): se puede mirar, no cambiar.

## Cómo se cargan los datos en la pantalla

Para que la pantalla no se vacíe al moverse por ella ni al guardar algo:

- `lib/ui/Cargando.svelte` deja a la vista lo anterior hasta que llega lo nuevo. «Cargando…» sale solo la primera vez.
  Los datos que se vuelven a pedir van con esta pieza y no con `{#await}`, que quita el contenido mientras espera.
- `lib/api/client.ts` recuerda cada consulta 30 segundos, para que volver a una pantalla sea inmediato. Cualquier
  escritura lo borra todo. Lo que cambie otra persona puede tardar esos 30 segundos en verse.
- `lib/ui/cambio-pantalla.ts` mantiene la pantalla anterior hasta que la nueva tiene sus datos, con un máximo de 0,4 s.
- En la planificación, la orden arrastrada sale ya en su sitio nuevo y vuelve al anterior si el servidor la rechaza.

## Deshacer un cambio

Al guardar un cambio sale abajo, durante 8 segundos, un aviso con «Deshacer» (`avisos.hecho` en
`lib/ui/toast.svelte.ts`). Solo se deshace el último cambio.

- Casi todo se deshace desde la pantalla, volviendo a guardar los datos de antes con las mismas rutas y permisos.
- Trasladar una máquina, cambiarle el código, darla de baja o volver a ponerla en uso queda en `activo_eventos`, con su
  fecha y su motivo ([ADR 0026](adr/0026-vida-de-las-maquinas.md)). Su criticidad sale de una evaluación con criterios
  ([ADR 0027](adr/0027-criticidad-con-criterios.md)).
- Los manuales, planos y procedimientos tienen revisiones que se aprueban, y quien los consulta solo ve la que vale
  ([ADR 0029](adr/0029-documentos-con-revisiones.md)). Se pide leer cada revisión y se numeran las copias en papel
  ([ADR 0116](adr/0116-lecturas-y-copias-de-documentos.md)). Antes de aprobar se puede pedir el visto bueno de otras
  personas, y se ve qué documentos faltan en cada máquina
  ([ADR 0117](adr/0117-vistos-buenos-y-documentos-obligatorios.md)).
- Los datos técnicos que se piden a cada clase de máquina se guardan por versiones, y cambiarlos no borra lo ya puesto
  ([ADR 0032](adr/0032-ficha-tecnica-y-piezas.md)). Un inventario no cambia ninguna máquina hasta que alguien decide qué se
  hace con lo que no cuadra ([ADR 0033](adr/0033-inventario-de-maquinas.md)).
- Los mensajes con quien avisó y los avisos repetidos se guardan en la orden
  ([ADR 0034](adr/0034-hablar-con-quien-avisa.md)), por qué no siguió y si lo arreglado funciona
  ([ADR 0088](adr/0088-respuesta-a-los-avisos.md)) y lo que se nota ([ADR 0089](adr/0089-que-se-nota.md)), igual que sus esperas, los documentos usados y la orden que termina lo
  pendiente ([ADR 0035](adr/0035-seguimiento-de-ordenes.md)).
- Los plazos de una avería se guardan al avisar, y si se cumplieron se calcula con su estado y sus fechas
  ([ADR 0036](adr/0036-prioridad-y-plazos.md)).
- Las existencias solo cambian con movimientos. Un traslado, un recuento o una corrección apuntan otros y no tocan los de
  antes ([ADR 0037](adr/0037-traslados-y-recuentos.md)). Un inventario reparte ese
  recuento en jornadas y guarda lo que había en su día ([ADR 0107](adr/0107-inventarios-del-almacen-por-jornadas.md)). Una solicitud de compra se aprueba antes de pasar a un pedido, y lo
  que llega y hay que revisar no cuenta en las existencias hasta aceptarlo
  ([ADR 0038](adr/0038-solicitudes-y-revision-de-lo-que-llega.md)). De lo aprobado se puede pedir
  precio a varios proveedores y repartir la compra entre ellos ([ADR 0114](adr/0114-ofertas-de-material.md)). Las piezas que se arreglan no cuentan hasta que
  se comprueban ([ADR 0115](adr/0115-reparar-piezas-del-almacen.md)).
- Un plan toca por fecha, por horas o por lo que llegue antes, y se aplaza con motivo. Cada orden guarda el día que le tocaba,
  y con eso se cuenta lo que se hace a tiempo ([ADR 0039](adr/0039-cuando-toca-un-plan.md)).
- La previsión (`GET /api/planes/prevision`) repite cada plan sobre el papel, suponiendo que se hace el día que toca, y suma horas
  y repuestos por mes. No guarda nada ni crea órdenes.
- De cada foto o documento se guarda su SHA-256, que se comprueba al abrirlo. Un PDF con programas, o que no se puede
  comprobar, queda retenido hasta que lo libera quien gestiona la máquina o la orden
  ([ADR 0024](adr/0024-archivos-protegidos.md)).
- El estado de una orden lo deshace el servidor (`POST /api/ordenes/{id}/deshacer`): solo quien hizo el cambio, en los
  dos minutos siguientes, y queda en el historial.
- No llevan «Deshacer», a propósito: terminar y cerrar órdenes, movimientos y pedidos de almacén, medidas y horas de
  uso, aprobación de gastos y presupuesto de un proveedor, contraseñas, fotos borradas, estados de una organización, importaciones y
  altas de fichas (máquinas, personas, órdenes…).

## Ciclo de vida de una orden

```
aviso ──aprobar──▶ pendiente ──asignar──▶ asignada ──iniciar──▶ en_curso ──terminar──▶ terminada ──cerrar──▶ cerrada
  └─rechazar─▶ cancelada ◀──cancelar── (pendiente, asignada, en_espera)     en_curso ⇄ en_espera      terminada ─reabrir─▶ en_curso
```

Las reglas están en `apps/server/src/features/ordenes/domain/estados.ts` y la pantalla solo enseña los botones que
devuelve el servidor (`acciones`).

## Arrancar en local

```sh
cd gmao
npm install
npx wrangler d1 migrations apply gmao --local -c apps/server/wrangler.toml
npm run dev        # servidor en :8787 y pantalla en :5173
```

La primera vez que se abre la pantalla pide crear la cuenta de administrador.
