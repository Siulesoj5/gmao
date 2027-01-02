# Decisiones de arquitectura (ADR)

Cada decisión que cuesta deshacer se apunta aquí, con su contexto y las alternativas que se descartaron. Se copia
`plantilla.md` con el número siguiente. Una decisión no se borra: si cambia, se escribe otra que la sustituye.

| N.º                                                         | Decisión                                                                                           |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| [0001](0001-registrar-decisiones.md)                        | Registrar las decisiones de arquitectura                                                           |
| [0002](0002-sveltekit-en-modo-spa.md)                       | La pantalla es una SPA con SvelteKit                                                               |
| [0003](0003-hono-en-cloudflare-workers.md)                  | El servidor es Hono en Cloudflare Workers, con D1                                                  |
| [0004](0004-contrato-openapi.md)                            | Un contrato OpenAPI entre pantalla y servidor                                                      |
| [0005](0005-pruebas-en-carpeta-tests.md)                    | Las pruebas viven en `tests/`, fuera del código                                                    |
| [0006](0006-licencia-agpl.md)                               | Licencia AGPL-3.0 y enlace «Código fuente»                                                         |
| [0007](0007-monorepo-y-vertical-slices.md)                  | Monorepo y una carpeta por funcionalidad                                                           |
| [0008](0008-roles-y-permisos-en-el-servidor.md)             | Cinco roles con permisos, comprobados en el servidor                                               |
| [0009](0009-cierre-en-dos-pasos.md)                         | El cierre de una orden lo valida una segunda persona                                               |
| [0010](0010-modulos-de-mantenimiento-segun-une-en-13306.md) | Los módulos de mantenimiento siguen la UNE-EN 13306:2018                                           |
| [0011](0011-planificacion-y-planta.md)                      | Planificación y planta sin servicios externos                                                      |
| [0012](0012-varias-organizaciones-en-una-instalacion.md)    | Varias organizaciones en una instalación, con permisos por ámbito                                  |
| [0013](0013-fundamentos-de-la-administracion.md)            | Fundamentos de la administración: ámbito central, auditoría inalterable y permisos explicables     |
| [0014](0014-identidad-relaciones-y-cuentas.md)              | Identidad: persona, relación con cada organización y cuenta                                        |
| [0015](0015-todos-los-datos-desde-maestros.md)              | Todos los datos del programa se ven desde Maestros                                                 |
| [0016](0016-modelos-y-componentes.md)                       | Modelos de máquina y componentes montados                                                          |
| [0017](0017-configuracion-versionada.md)                    | La configuración de cada organización se versiona y los cambios de riesgo se aprueban              |
| [0018](0018-derechos-de-uso-y-cuotas.md)                    | Derechos de uso y cuotas por organización, independientes de los roles                             |
| [0019](0019-maestros-gobernados.md)                         | Tablas maestras gobernadas: estados, validación, extensiones locales y unidades con conversión     |
| [0020](0020-segundo-factor-y-verificacion-reciente.md)      | Segundo factor, confirmación reciente y sesiones que caducan sin uso                               |
| [0021](0021-peticiones-repetidas.md)                        | Una escritura repetida se hace una sola vez                                                        |
| [0022](0022-acceso-de-emergencia.md)                        | Acceso de emergencia para personas designadas antes                                                |
| [0023](0023-registro-de-tareas-automaticas.md)              | Las tareas automáticas quedan registradas, se reintentan y avisan si fallan                        |
| [0024](0024-archivos-protegidos.md)                         | Los archivos llevan huella y los PDF sospechosos se retienen                                       |
| [0025](0025-copias-de-seguridad.md)                         | Copias de seguridad cifradas, fuera de Cloudflare y comprobadas                                    |
| [0026](0026-vida-de-las-maquinas.md)                        | Traslados, códigos y bajas de las máquinas quedan en su historial, con motivo                      |
| [0027](0027-criticidad-con-criterios.md)                    | La criticidad de una máquina se evalúa con criterios, pesos y vetos                                |
| [0028](0028-contador-de-horas.md)                           | Las horas se corrigen sin borrar y siguen al cambiar el cuentahoras                                |
| [0029](0029-documentos-con-revisiones.md)                   | Los documentos tienen revisiones que se aprueban, y solo vale una cada día                         |
| [0030](0030-roles-propios.md)                               | Roles propios de cada organización a partir de los roles del programa                              |
| [0031](0031-restricciones-por-campo.md)                     | Restricciones por campo: ver o cambiar un dato concreto pide un permiso                            |
| [0032](0032-ficha-tecnica-y-piezas.md)                      | Los datos técnicos se piden por clase y las piezas se apuntan por máquina                          |
| [0033](0033-inventario-de-maquinas.md)                      | El inventario apunta lo que se ve y no cambia nada hasta que alguien lo decide                     |
| [0034](0034-hablar-con-quien-avisa.md)                      | Se habla con quien avisa, y un aviso repetido se une al que ya estaba                              |
| [0035](0035-seguimiento-de-ordenes.md)                      | Una orden dice por qué se paró, con qué documentos se hizo y dónde sigue lo pendiente              |
| [0036](0036-prioridad-y-plazos.md)                          | La prioridad de una avería sale de su gravedad y su urgencia, y cada organización pone sus plazos  |
| [0037](0037-traslados-y-recuentos.md)                       | El almacén se cuenta entero, se traslada y se corrige con movimientos                              |
| [0038](0038-solicitudes-y-revision-de-lo-que-llega.md)      | Se pide antes de comprar y se revisa antes de usar                                                 |
| [0039](0039-cuando-toca-un-plan.md)                         | Un plan dice cuándo toca, por qué y si se cumple                                                   |
| [0040](0040-historial-de-cambios.md)                        | Historial de cambios con antes y después, y comparación de versiones                               |
| [0041](0041-operaciones-en-bloque.md)                       | Operaciones en bloque con la misma API, simuladas antes de hacerlas                                |
| [0042](0042-consola-por-ambito.md)                          | Consola de administración por ámbito: solo lo autorizado, contado en lo suyo                       |
| [0043](0043-puesta-en-marcha.md)                            | Puesta en marcha: pasos obligatorios y recomendados con estado de preparación                      |
| [0044](0044-cierre-de-organizaciones.md)                    | Cierre: accesos, integraciones, exportación autorizada, conservación y eliminación                 |
| [0045](0045-idiomas-de-la-interfaz.md)                      | Idiomas de la interfaz: el español de clave, catalán e inglés, maestros por persona                |
| [0046](0046-integraciones.md)                               | Integraciones: un conector por organización, con su cuenta técnica y eventos que no se repiten     |
| [0047](0047-api-versionada-y-barrido-de-permisos.md)        | API con versión en la ruta y un barrido que deniega cada escritura a quien solo consulta           |
| [0048](0048-importaciones-con-informe-y-conciliacion.md)    | Importaciones: simulación con informe por clase de problema, historial y conciliación posterior    |
| [0049](0049-transferencias-a-entornos-de-prueba.md)         | Ampliar un entorno de prueba: simular, aprobar por otra persona, conciliar y deshacer              |
| [0050](0050-contratos-y-garantias.md)                       | Un contrato o una garantía dice qué máquinas cubre, y la orden dice si se usa                      |
| [0051](0051-gastos-y-tarifas.md)                            | Los gastos sin orden se apuntan aparte, y cada orden guarda lo que costaba la hora                 |
| [0052](0052-servicios-del-proveedor.md)                     | Ofertas, tiempos y reclamaciones a proveedores se apuntan en la orden                              |
| [0053](0053-no-conformidades.md)                            | Una no conformidad no se cierra hasta comprobar que lo que se hizo ha funcionado                   |
| [0054](0054-aparatos-de-medida.md)                          | Si se puede medir con un aparato se calcula de lo comprobado, y lo medido cuando fallaba se revisa |
| [0055](0055-indicadores.md)                                 | Un catálogo de indicadores, objetivos de cada organización y meses que se cierran                  |
| [0056](0056-calendario-laboral.md)                          | El horario del taller lo pone cada organización, y los plazos pueden contar solo ese horario       |
| [0057](0057-ausencias-y-suplentes.md)                       | Mientras alguien no está, sus avisos llegan también a quien le sustituye                           |
| [0058](0058-lotes-y-series.md)                              | Lo que se lleva por lotes o con número de serie dice de cuál es cada movimiento                    |
| [0059](0059-plantillas-de-plan.md)                          | Los planes de un modelo son la plantilla de los de sus máquinas, y nada se propaga solo            |
| [0060](0060-retencion-y-bloqueos.md)                        | Retención por categoría que el cierre respeta, y bloqueos por investigación que impiden eliminar   |
| [0061](0061-aviso-de-copias-y-entorno.md)                   | Aviso cuando una copia falla o falta, y copias de pruebas que no se restauran sobre producción     |
| [0062](0062-plan-de-continuidad.md)                         | Plan de continuidad con objetivos de recuperación por servicio y simulaciones que lo comparan      |
| [0063](0063-restaurar-una-organizacion.md)                  | Restaurar una sola organización, coherente y validada, solo en una base de pruebas                 |
| [0064](0064-versiones-y-retirada.md)                        | Versión instalada, compatibilidad del esquema, notas de publicación y retirada con aviso           |
| [0065](0065-migraciones-ensayadas.md)                       | Migraciones con copia previa, ensayo en la copia y comprobación después                            |
| [0066](0066-expedientes-de-soporte.md)                      | Expedientes de soporte con plazos y escalado, y mantenimiento técnico de la plataforma             |
| [0067](0067-observabilidad.md)                              | Observabilidad: métricas de peticiones e instalación, umbrales, alertas y alerta de prueba         |
| [0068](0068-ambitos-de-entorno.md)                          | Ámbitos de entorno con las mismas barreras, y promoción del programa entre instalaciones           |
| [0069](0069-actualizaciones-anunciadas.md)                  | Actualizaciones anunciadas con ventanas por organización; la versión en marcha las da por hechas   |
| [0070](0070-versiones-de-plan.md)                           | Lo que dice un plan se cambia por versiones, y puede hacer falta que otra persona lo apruebe       |
| [0071](0071-auditorias.md)                                  | Una auditoría no acaba con el informe, sino cuando se resuelve lo que salió                        |
| [0072](0072-controles.md) | Lo que se mide se compara solo, y lo que no sale bien lo decide una persona |
| [0073](0073-estudios-de-proceso.md) | Un proceso se compara consigo mismo, y no se dice que cabe si hay motivos para dudar |
| [0074](0074-valoracion-de-proveedores.md) | La nota de un proveedor sale de lo que ya consta, y la homologación la decide una persona |
| [0075](0075-proyectos-de-mejora.md) | Un proyecto de mejora se mide: de dónde se parte, a cuánto se quiere llegar y si se llega |
| [0076](0076-pendiente-de-calidad.md) | Lo pendiente de calidad se ve junto, y lo que se retrasa llega a quien planifica |
| [0077](0077-amfe.md) | Lo que puede fallar se piensa antes, se puntúa y se decide |
| [0078](0078-autoevaluacion.md) | La organización se evalúa a sí misma: primero cada uno por su lado, luego una nota entre todos |
| [0079](0079-muestreo-en-tandas.md) | Si la primera muestra sale dudosa se miran más, y se ve lo que deja pasar cada plan |
| [0080](0080-pruebas-de-calidad.md) | Lo de calidad lleva sus fotos y certificados, y muchas medidas se apuntan con una hoja |
| [0081](0081-sistema-de-calidad.md) | Los procesos, lo que hay que cumplir y los riesgos se apuntan y se repasan |
| [0082](0082-objetivos-y-revision.md) | Los objetivos se miden solos y la dirección repasa con las cifras delante |
| [0083](0083-fiarse-de-las-medidas.md) | Se comprueba si un aparato da medidas de fiar en el trabajo de cada día |
| [0084](0084-firmas-y-entregas.md) | Los archivos de calidad se revisan y se firman, y cada organización pide lo suyo en cada fase |
| [0085](0085-entregas-a-personas.md) | Las herramientas y los EPI se entregan a una persona, y se sabe qué tiene y qué le falta |
| [0086](0086-turnos-y-horas-libres.md) | Cada persona tiene su turno, y el plan cuenta con las horas que le quedan de verdad |
| [0087](0087-competencias-y-formacion.md) | Se apunta qué sabe hacer cada persona, y lo obligatorio de una máquina se comprueba al asignar |
| [0088](0088-respuesta-a-los-avisos.md) | A quien avisa se le dice por qué no sigue su aviso, y dice si lo arreglado funciona |
| [0089](0089-que-se-nota.md) | Quien avisa dice qué se nota, y no qué ha fallado |
| [0090](0090-paradas-programadas.md) | Una parada programada tiene trabajos que dependen unos de otros y fechas acordadas que no cambian |
| [0091](0091-semana-acordada.md) | La semana se acuerda, y lo acordado no cambia al mover órdenes |
| [0092](0092-reglas-de-atencion.md) | Los plazos de una avería cambian con la especialidad, la máquina y lo que se espera |
| [0093](0093-papeles-de-las-personas.md) | Un título o un carné no cuenta hasta que otra persona lo comprueba |
| [0094](0094-normas-y-requisitos.md) | Una versión nueva de una ley no vale hasta que alguien la aprueba, y el programa no busca los cambios |
| [0095](0095-maletines-y-hojas-de-turnos.md) | Lo que va en un maletín sale del almacén, y al contarlo se sabe qué falta; los turnos se traen de una hoja |
| [0096](0096-descansos-y-llamadas-de-guardia.md) | El programa avisa de los descansos cortos y del exceso de horas, y no los impide |
| [0097](0097-recuento-de-lo-entregado.md) | Cada persona cuenta lo suyo, y lo que no cuadra lo decide quien lleva el almacén |
| [0098](0098-borradores-etiquetas-y-busquedas.md) | Un aviso a medias es solo de quien lo escribe, las etiquetas no demuestran nada y compartir una búsqueda no da acceso |
| [0099](0099-planes-en-borrador.md) | Los planes se preparan y se comparan en borrador, y el reparto se propone sin aplicarlo |
| [0100](0100-avisos-de-una-hoja.md) | Los avisos traídos de una hoja entran sin aprobar, todos o ninguno |
| [0101](0101-analisis-del-almacen.md) | El análisis del almacén se calcula al mirarlo, y solo se guarda lo que se decide guardar |
| [0102](0102-presupuesto-aprobado-y-meses-cerrados.md) | Un presupuesto aprobado se cambia explicándolo, y un mes cerrado no cambia |
| [0103](0103-visitas-y-recepcion-de-trabajos.md) | Una visita que se mueve deja rastro, y el trabajo de fuera se acepta antes de cerrar |
| [0104](0104-papeles-de-proveedores.md) | Sin los papeles obligatorios en regla no se confirma la visita de un proveedor |
| [0105](0105-alcance-de-proveedores.md) | Qué máquinas puede atender un proveedor: manda lo más concreto, y a quien no puede no se le encarga |
| [0106](0106-materiales-y-pendientes-de-proveedores.md) | Lo que trae y se lleva un proveedor se apunta en la orden y no mueve el almacén |
| [0107](0107-inventarios-del-almacen-por-jornadas.md) | El inventario del almacén se reparte en jornadas y tiene su propio día |
| [0108](0108-encargos-que-no-caben-en-el-presupuesto.md) | Un encargo que no cabe en el presupuesto se avisa o se para |
| [0109](0109-coste-previsto-de-los-planes.md) | Lo que costarán los planes se calcula, y lo que no se sabe se dice |
| [0110](0110-unidades-de-obra.md) | Las unidades de obra tienen versiones y su precio se fija al aprobarlas |
| [0111](0111-presupuestos-de-trabajos.md) | El presupuesto de un trabajo guarda sus versiones y los precios con que se hizo |
| [0112](0112-revisiones-de-externalizacion.md) | Si compensa encargar fuera se mira cada cierto tiempo, comparando trabajos parecidos |
| [0113](0113-material-y-recuentos-en-la-planificacion.md) | La planificación dice qué día llega el material, y calla si no se sabe |
| [0114](0114-ofertas-de-material.md) | De lo aprobado se pide precio a varios, se compara y elige una persona, que dice por qué |
| [0115](0115-reparar-piezas-del-almacen.md) | Una pieza arreglada no cuenta en el almacén hasta que se comprueba, y entra a lo que ha costado |
| [0116](0116-lecturas-y-copias-de-documentos.md) | Se pide leer cada revisión y se vuelve a pedir con la nueva; las copias en papel se numeran y se recogen |
| [0117](0117-vistos-buenos-y-documentos-obligatorios.md) | Una revisión puede pedir el visto bueno de otras personas antes de aprobarse, y se dice qué documentos no pueden faltar en cada máquina |
| [0118](0118-panel-a-medida.md) | «Mi resumen» se compone de piezas: la organización prepara un panel por perfil, con versiones, y cada persona se puede hacer el suyo |
| [0119](0119-propuestas-del-preventivo-y-urgencias.md) | Las órdenes del preventivo se pueden proponer antes de mandarse, y una urgencia ya atendida se apunta después y la revisa otra persona |
| [0120](0120-puestos-de-maquina.md) | El puesto sigue aunque se cambie la máquina, con su historia y los planes que se quedan en él, que se revisan antes de crear órdenes |
| [0121](0121-varias-ordenes-para-una-averia.md) | Una avería puede llevar varias órdenes y una orden valer para varias; la que frena se cierra antes y el fallo se cuenta una vez |
| [0122](0122-datos-por-revisar.md) | El programa dice qué datos no cuadran o faltan y dónde se corrigen, pero no corrige ninguno |
| [0123](0123-informes.md) | Un informe guarda sus cifras al prepararse, lo aprueba una persona y, si cambia algo, se hace otra revisión |
| [0124](0124-coste-de-las-paradas.md) | Lo que se pierde con las paradas es una estimación aparte, cuenta cada hora una vez y solo con una tarifa aprobada |
| [0125](0125-objetivos-por-maquina.md) | El objetivo más cercano manda: la máquina, su sitio o la organización. Una alerta sigue abierta hasta volver al objetivo |
| [0126](0126-expediente-de-la-orden.md) | Al cerrar una orden se guarda la huella de lo que se hizo; después solo se añaden aclaraciones |
| [0127](0127-avisos-para-mas-tarde.md) | Los avisos se pueden dejar para más tarde y elegir cuáles salen en la campana, menos los urgentes |
| [0128](0128-informes-de-especialistas.md) | Un informe separa lo visto, lo que se cree y lo que se espera; propone, y quien planifica decide |
| [0129](0129-prevision-del-consumo.md) | La previsión de cada repuesto usa el método que menos se ha equivocado y dice cuánto; probar otra forma de pedir no cambia nada |
| [0130](0130-documentos-por-modelo-y-serie.md) | Un documento vale para modelos y números de serie, con máquinas quitadas a mano; si falta la serie, no se da por bueno |
| [0131](0131-indicadores-propios.md) | Indicadores propios con una cuenta limitada sobre las cifras del programa; se prueban, se publican por versiones y no ejecutan código |
| [0132](0132-documentos-por-atender.md) | Lo pendiente de los documentos, junto; los enlaces los mira una persona, el programa no los abre |
| [0133](0133-firme-o-con-condicion.md) | Una orden se acuerda firme o con condición, y lo que no es seguro no se acuerda ni con prisa |
| [0134](0134-codigos-y-datos-de-documentos.md) | Los códigos de los documentos los pone el programa por tipo, y la ficha admite datos propios con su obligación |
| [0135](0135-objetivos-entre-dos-valores.md) | El objetivo de un indicador puede ser estar entre dos valores, con un margen antes de ir mal |
| [0136](0136-alcance-de-no-conformidades.md) | Una no conformidad lleva la lista de lo que puede estar igual, y no se cierra hasta mirarlo todo |
| [0137](0137-validar-trabajos-delicados.md) | Los trabajos con peligro o de inspección obligatoria los valida quien no ha trabajado en ellos |
| [0138](0138-enlaces-entre-maquinas.md) | Una máquina puede alimentar, controlar, necesitar o sustituir a otra, y se ve a cuáles afecta una parada |
| [0139](0139-clases-de-sitio-y-otros-numeros.md) | Una ubicación puede decir qué es, y una máquina guarda sus números en otros sitios |
| [0140](0140-cerrar-con-algo-pendiente.md) | Una orden se puede dar por buena con algo pendiente si tiene quién y para cuándo; en los trabajos delicados, no |
| [0141](0141-revisiones-que-cubren-otras.md) | Una revisión grande puede incluir otras de la misma máquina, que cuentan como hechas al hacerla |
| [0142](0142-maquinas-fuera-de-su-sitio.md) | De una máquina prestada, en reparación o de viaje se sabe dónde está, quién responde y cuándo vuelve |
| [0143](0143-con-que-se-ha-medido.md) | Con qué aparato se ha hecho cada medida de una orden, y todo lo que queda en duda si medía mal |
| [0144](0144-corregir-sin-borrar.md) | Las horas, las medidas y la producción se corrigen diciendo por qué, y queda lo que ponía |
| [0145](0145-contadores.md) | Cada máquina cuenta también kilómetros, ciclos o piezas, y un plan puede tocar al llegar a ellos |
| [0146](0146-pedir-a-otros.md) | Desde una no conformidad se pide parar, apartar o revisar a quien le toca, y consta lo que contesta |
| [0147](0147-limites-y-medidas-de-hoja.md) | Cada medida se juzga con los límites de su día, y se traen medidas de una hoja sin repetirlas |
| [0148](0148-reparto-de-costes.md) | El coste de una orden se puede repartir entre máquinas o centros de coste sin cambiar el total |
| [0149](0149-como-va-el-almacen.md) | Las cifras del almacén se ven por partes, comparadas con el periodo anterior, y sin datos no ponen cero |
| [0150](0150-indicadores-favoritos.md) | El catálogo de indicadores se filtra por tema, estado y quién lo lleva, y cada persona marca los suyos |
| [0151](0151-reclamaciones-de-calidad.md) | Lo que reclama un cliente, o se reclama a un proveedor, se apunta en la no conformidad y hay que contestarlo para cerrarla |
| [0152](0152-averias-que-vuelven.md) | La orden dice si la avería ya había pasado, cómo se arregló y si la reparación sigue en garantía |
| [0153](0153-presupuesto-por-meses.md) | El presupuesto del año se puede repartir por meses, y el gasto se compara con lo que tocaba |
| [0154](0154-pantallas-del-taller.md) | La pantalla del taller se abre con un enlace propio, sin la cuenta de nadie, y enseña lo mínimo |
| [0155](0155-carga-de-las-proximas-semanas.md) | El trabajo que viene se compara con las horas del equipo, con lo que ya tiene orden y lo que tocará por separado |
| [0156](0156-tipos-de-no-conformidad.md) | Cada tipo de no conformidad dice quién la lleva, quién autoriza y el plazo; cambiarlo no toca las que ya hay |
| [0157](0157-numeracion-de-calidad.md) | Cada organización numera lo suyo en calidad; el número lo pone la base de datos y no se repite ni cambia |
| [0158](0158-areas-de-calidad.md) | Las áreas de calidad abarcan un sitio o un proceso; lo que falla en una máquina va a la suya y a quien responde |
| [0159](0159-datos-propios-de-calidad.md) | Cada organización pide sus propios datos en las no conformidades; cambiarlos no toca lo ya apuntado |
| [0160](0160-quien-responde-de-cada-maquina.md) | Cada máquina dice quién la mantiene y quién responde de su uso, que se enteran de sus averías; un número de serie repetido pide un motivo |
| [0161](0161-prioridad-para-planificar.md) | Una orden se planifica antes o después de lo que le toca diciendo por qué, sin cambiar su prioridad ni sus plazos |
| [0162](0162-maquinas-a-medias.md) | Una ficha de máquina se guarda a medias aparte y no cuenta como máquina hasta que se da de alta completa |
| [0163](0163-codigos-automaticos.md) | El programa pone el código de máquinas, repuestos y proveedores si se deja vacío, como diga cada organización |
| [0164](0164-ficha-completa.md) | La ficha dice qué le falta y distingue lo que no se sabe de lo que no hace falta; foto principal y hasta cuándo se tiene una máquina ajena |
| [0165](0165-otros-formatos.md) | Se guardan también hojas de cálculo, planos y copias de autómatas, que solo se descargan; con macros o programas dentro se retienen |
| [0166](0166-programas-y-condiciones.md) | De cada máquina se apunta qué programas lleva, con la copia de cada versión, y cuánto trabaja, en qué sitio y con qué energías |
| [0167](0167-lo-que-no-cumple-un-proveedor.md) | Lo que un proveedor no cumple sale solo de las órdenes y los pedidos, con los plazos aparte de lo mal hecho |
| [0168](0168-llevarse-la-semana.md) | La semana se imprime, se baja en una hoja de cálculo o se lleva al calendario del móvil |
| [0169](0169-hojas-seguras-y-pantallas-accesibles.md) | Las hojas que se bajan no llevan fórmulas ajenas y las pantallas cumplen los mínimos de contraste y tamaño |
| [0170](0170-estimado-y-factura.md) | Lo que cobra un proveedor puede ser un cálculo hasta que llegue su factura, y los abonos son de un gasto concreto |
| [0171](0171-tarifas-y-recargos.md) | Cada hora cuesta lo que valía el día en que se trabajó, más el recargo si es extra, de noche o en festivo |
| [0172](0172-gasto-o-inversion.md) | Un trabajo cuenta como inversión solo si lo acepta quien lleva los costes |
| [0173](0173-planes-desde-una-hoja.md) | Los planes se traen de una hoja, con simulación y sin adivinar cada cuánto tocan |
| [0174](0174-medidas-que-faltan-y-confirmar-la-alarma.md) | Se avisa si no llegan medidas; límites por los dos lados y alarma con varias medidas |
| [0175](0175-cambiar-maquinas-desde-una-hoja.md) | Una hoja también cambia las máquinas que ya están, y se puede dar de alta otra igual |
| [0176](0176-pasos-que-preguntan.md) | Los pasos de una gama preguntan algo más que «bien o mal», y algunos solo salen si hacen falta |
| [0177](0177-planificar-varias-ordenes.md) | Día y persona para varias órdenes a la vez, viendo antes a quién se le junta trabajo |
| [0178](0178-lo-que-sale-mal-en-un-paso.md) | Una orden no se cierra sin decir qué se hace con cada cosa que salió mal |
| [0179](0179-personas-desde-una-hoja.md) | Las personas se traen de una hoja y entran sin contraseña hasta que se les da una |
| [0180](0180-avisar-de-repuestos-parecidos.md) | Antes de dar de alta un repuesto se avisa de los que se le parecen y se dice en qué se diferencia |
| [0181](0181-juntar-repuestos-repetidos.md) | Dos repuestos repetidos se juntan en uno: pasa lo vivo y lo cerrado se queda como estaba |
| [0182](0182-contar-el-almacen-por-partes.md) | El almacén se cuenta por partes: cada repuesto, cada cierto tiempo según lo que importa |
| [0183](0183-horas-que-no-son-de-ordenes.md) | Las reuniones y otras tareas se apuntan aparte, sin máquina, y el plan descuenta sus horas |
| [0184](0184-versiones-de-la-lista-de-piezas.md) | Cada cambio en la lista de piezas de una máquina guarda la lista entera, desde cuándo vale y por qué |
| [0185](0185-arreglar-o-cambiar.md) | Lo que cuesta tener cada máquina, y seguir con ella o cambiarla por coste anual equivalente |
| [0186](0186-cambiar-repuestos-desde-una-hoja.md) | Cambiar muchos repuestos desde una hoja, y descargarla ya rellena |
| [0187](0187-juntar-proveedores-repetidos.md) | Encontrar los proveedores dados de alta dos veces y juntarlos sin perder su historia |
| [0188](0188-lo-que-cuesta-lo-que-sale-mal.md) | Lo que cuesta cada no conformidad y, en conjunto, lo que sale mal |
| [0189](0189-caracteristicas-de-los-repuestos.md) | Qué medidas se piden a cada familia de repuestos, y compararlos por ellas |
| [0190](0190-equivalentes-dados-por-buenos.md) | Equivalentes con condiciones, quién los da por buenos y cómo se usan en una orden |
| [0191](0191-sacar-antes-lo-que-antes-caduca.md) | Proponer el lote que antes caduca y decir por qué se coge otro |
| [0192](0192-comparar-maquinas-iguales.md) | Comparar las máquinas del mismo modelo y avisar de la que falla más |
| [0193](0193-ocho-pasos.md) | Resolver una no conformidad en equipo y en ocho pasos (8D) |
| [0194](0194-donde-se-puede-guardar.md) | Decir dónde se puede guardar cada repuesto y avisar si no es su sitio |
| [0195](0195-repaso-de-los-maestros.md) | Ver juntos lo repetido, lo que está a medias y lo que no se usa en los datos maestros |
| [0196](0196-lo-que-costara.md) | Calcular lo que costará el mantenimiento tres años y probar qué pasa si cambian los precios o las averías |
| [0197](0197-cuentas-del-almacen.md) | Comprobar que lo que hay en el almacén cuadra con lo que ha entrado y salido, y arreglarlo contando |
| [0198](0198-mover-y-juntar-ubicaciones.md) | Mover una ubicación con lo que tiene dentro, o juntar dos repetidas, viendo antes lo que cambia |
| [0199](0199-comprar-por-cajas.md) | Comprar por cajas, rollos o bidones y guardar por unidades |
| [0200](0200-correspondencias-de-importacion.md) | Correspondencias de columnas y valores para migrar desde otro programa, también por la API        |
| [0201](0201-soporte-con-escritura-autorizada.md) | El soporte solo cambia lo que la organización le autoriza de forma expresa en cada acceso |
| [0202](0202-personalizacion-por-niveles.md) | Cada organización, unidad y perfil quita pantallas del menú y elige con cuál se entra; solo presentación |
| [0203](0203-historial-de-precios-de-compra.md) | Guardar los precios y plazos que ha tenido cada proveedor, con su fecha y su origen |
| [0204](0204-otros-nombres.md) | Apuntar de qué otras formas se llama a un código, para encontrarlo |
| [0205](0205-marcas.md) | Una ficha por marca, con sus otros nombres, quién la fabrica y quién la vende o la repara |
| [0206](0206-gastos-de-todas.md) | Los gastos sin máquina se reparten entre todas según una regla; cada reparto se guarda |
| [0207](0207-importancia-de-repuestos.md) | La importancia de un repuesto se mira en cada máquina; la ficha solo la cambia una persona |
| [0208](0208-codigos-y-etiquetas-del-almacen.md) | Otros códigos por repuesto, lectura de códigos y etiquetas con QR para repuestos y huecos |
| [0209](0209-material-de-otros.md) | Lo de terceros solo se gasta con permiso de su dueño; cambiar de dueño es un paso aparte |
| [0210](0210-consigna-por-pagar.md) | De la consigna se lleva la cuenta de lo gastado y por pagar; no crea gastos nuevos |
| [0211](0211-material-protegido.md) | Lo protegido de un repuesto no se gasta ni se reserva sin un permiso con motivo y fecha |
| [0212](0212-con-cuanto-se-acabara-el-anio.md) | La previsión del año suma lo gastado, lo decidido y lo que se calcula que falta, por separado |
| [0213](0213-imprevistos-y-cambio-de-anio.md) | Una parte del presupuesto se guarda para imprevistos, y lo que sobra pasa al año siguiente si alguien lo decide |
| [0214](0214-pasos-con-tabla-archivo-y-firma.md) | Un paso de una gama puede pedir un archivo, una firma o una tabla con lo de cada punto |
