# Roles y permisos

La fuente de verdad es `gmao/apps/server/src/features/usuarios/domain/roles.ts`. Esta tabla la resume.

| Permiso                                                           | Administrador | Responsable | Técnico | Operador | Consulta | Soporte | Plataforma |
| ----------------------------------------------------------------- | :-----------: | :---------: | :-----: | :------: | :------: | :-----: | :--------: |
| Gestionar personas (`usuarios.gestionar`)                         |       ✓       |             |         |          |          |         |            |
| Configuración (`ajustes.gestionar`)                               |       ✓       |             |         |          |          |         |     ✓      |
| Ver máquinas (`activos.ver`)                                      |       ✓       |      ✓      |    ✓    |    ✓     |    ✓     |         |            |
| Dar de alta y cambiar máquinas (`activos.editar`)                 |       ✓       |      ✓      |         |          |          |         |            |
| Registrar horas de uso (`uso.registrar`)                          |       ✓       |      ✓      |    ✓    |    ✓     |          |         |            |
| Ver todas las órdenes (`ordenes.ver_todas`)                       |       ✓       |      ✓      |    ✓    |          |    ✓     |         |            |
| Avisar de una avería (`ordenes.avisar`)                           |       ✓       |      ✓      |    ✓    |    ✓     |          |         |            |
| Aprobar, asignar, validar y cancelar (`ordenes.planificar`)       |       ✓       |      ✓      |         |          |          |         |            |
| Ejecutar y cerrar el parte (`ordenes.ejecutar`)                   |       ✓       |      ✓      |    ✓    |          |          |         |            |
| Ver planes preventivos (`preventivo.ver`)                         |       ✓       |      ✓      |    ✓    |          |    ✓     |         |            |
| Gestionar planes preventivos (`preventivo.gestionar`)             |       ✓       |      ✓      |         |          |          |         |            |
| Ver los documentos que valen (`documentos.ver`)                   |       ✓       |      ✓      |    ✓    |    ✓     |    ✓     |         |            |
| Preparar documentos y revisiones (`documentos.editar`)            |       ✓       |      ✓      |         |          |          |         |            |
| Aprobar y retirar documentos (`documentos.aprobar`)               |       ✓       |      ✓      |         |          |          |         |            |
| Ver la taxonomía (`taxonomia.ver`)                                |       ✓       |      ✓      |    ✓    |    ✓     |    ✓     |         |            |
| Ver indicadores y gráficas (`indicadores.ver`)                    |       ✓       |      ✓      |    ✓    |          |    ✓     |         |            |
| Ubicaciones y almacenes de la organización (`maestros.gestionar`) |       ✓       |             |         |          |          |         |            |
| Ver proveedores y sus estadísticas (`proveedores.ver`)            |       ✓       |      ✓      |    ✓    |          |    ✓     |         |            |
| Ver el almacén (`almacen.ver`)                                    |       ✓       |      ✓      |    ✓    |          |    ✓     |         |            |
| Sacar repuestos para una orden (`almacen.consumir`)               |       ✓       |      ✓      |    ✓    |          |          |         |            |
| Repuestos, pedidos, entradas e inventario (`almacen.gestionar`)   |       ✓       |      ✓      |         |          |          |         |            |
| Apuntar medidas de los puntos de medida (`preventivo.medir`)      |       ✓       |      ✓      |    ✓    |          |          |         |            |
| Ver costes y presupuesto (`costes.ver`)                           |       ✓       |      ✓      |         |          |    ✓     |         |            |
| Poner el presupuesto (`costes.gestionar`)                         |       ✓       |      ✓      |         |          |          |         |            |
| Apuntar la producción de un turno (`produccion.registrar`)        |       ✓       |      ✓      |         |    ✓     |          |         |            |
| Enviar sugerencias (`sugerencias.enviar`)                         |       ✓       |      ✓      |    ✓    |    ✓     |          |         |            |
| Gestionar el buzón de sugerencias (`sugerencias.gestionar`)       |       ✓       |      ✓      |         |          |          |         |            |
| Aprobar el gasto de trabajos externos (`compras.aprobar`)         |       ✓       |             |         |          |          |         |            |
| Administrar organizaciones (`organizaciones.gestionar`)           |       ✓       |             |         |          |          |         |     ✓      |
| Ver la auditoría (`auditoria.ver`)                                |       ✓       |             |         |          |          |         |     ✓      |
| Ver el panel de control (`panel.ver`)                             |       ✓       |      ✓      |         |          |    ✓     |         |            |
| Catálogos comunes de toda la instalación (`catalogos.gestionar`)  |       ✓       |             |         |          |          |         |     ✓      |
| Derechos de uso y cuotas (`derechos.gestionar`)                   |       ✓       |             |         |          |          |         |     ✓      |

El soporte no tiene ningún permiso propio. Mientras un administrador de una organización le autoriza el acceso,
tiene en ella los de solo consulta.

La administración de la plataforma (ADR 0013) administra organizaciones, catálogos comunes, ajustes generales,
derechos de uso y la auditoría, sin ningún permiso de mantenimiento. Para mirar los datos de una organización pide un acceso, como el
soporte, y mientras dura solo mira.

Ámbito central (ADR 0013): `catalogos.gestionar`, `ajustes.gestionar` y `derechos.gestionar` cambian lo común a toda
la instalación o lo que puede usar cada organización (ADR 0018). Solo
valen si vienen de la organización central (la persona es de ella o tiene allí un alcance) y nunca en un entorno de
prueba. El administrador de una planta tiene todo lo demás en su planta.
En las tablas maestras propone códigos al catálogo común (quedan pendientes hasta que los valida otra persona desde
la central) y añade los propios de su organización, que solo ven ella y las de debajo (ADR 0019).

Roles propios (ADR 0030): quien gestiona las personas de una organización crea roles a partir de los del programa,
añadiendo o quitando permisos (nunca uno que no tiene ni uno central), y los da a las personas de ella y de las de
debajo. Restricciones por campo (ADR 0031): quien la administra puede pedir un permiso más para ver o cambiar el
número de serie o el valor de reposición de las máquinas y el coste por hora de las personas.

Permisos por ámbito (ADR 0012):

- Los permisos del rol valen en la organización de la relación y en las que cuelgan de ella. Una persona puede tener
  relación con varias organizaciones, con un rol distinto en cada una (ADR 0014); donde no tiene relación, no tiene
  rol.
- A una persona se le pueden dar o quitar permisos sueltos además de los de su rol (por ejemplo, aprobar gastos sin
  más permisos técnicos): los permisos económicos van aparte de los técnicos. Valen en la organización donde se
  ponen y en las que cuelgan de ella, no en las demás de la persona.
- Una persona puede delegar en otra de su organización, por un tiempo (como mucho 90 días) y con motivo, permisos que
  tiene allí por su rol o por sus permisos propios. Nunca los de administración ni lo que a su vez le han delegado. Si
  quien delega pierde el permiso, la delegación deja de darlo (ADR 0014).
- Una tipología (interna, externa, formación…) no da ningún permiso. Una cuenta técnica tiene el rol que se le dé,
  nunca con más permisos de los que tiene quien la crea.
- Un permiso quitado a una persona (prohibido) prevalece sobre cualquier otra vía: rol, alcance o soporte.
- Un permiso concedido puede caducar: pide un motivo y, al caducar, se pierde sin tocar el rol.
- La simulación de permisos (Organizaciones › Simular permisos) dice qué puede hacer cada persona y de dónde sale cada
  permiso, con el mismo cálculo que el servidor.
- Un administrador puede serlo de una o varias organizaciones (alcance), con los permisos que se le den en cada una.
- Se puede limitar a qué máquinas tiene acceso cada persona; sin límite, ve todas las de su organización.
- Una orden no se asigna a quien no tiene las habilitaciones que pide la máquina, o las tiene caducadas.
- En una organización suspendida, en baja o archivada se puede mirar, pero no cambiar nada.

Reglas añadidas:

- Un técnico solo ejecuta las órdenes asignadas a él. El responsable y el administrador pueden hacerlo por cualquiera.
- El operador solo ve sus propios avisos. Lo que crea es siempre un aviso correctivo, que el responsable aprueba.
- Técnicos y operadores tienen una especialidad. Las especialidades son una tabla maestra que el administrador
  edita; de partida: mecánica, eléctrica, automatización, neumática e hidráulica, lubricación y general.
- Ubicaciones y almacenes los cambia el administrador de cada organización; el resto de tablas maestras
  (especialidades, familias de repuesto, magnitudes, proveedores, codificación de averías…), solo la organización
  central. Un código en uso no se borra: se da de baja y deja de
  ofrecerse, pero lo ya registrado lo conserva.
- Un técnico solo saca o devuelve repuestos de las órdenes asignadas a él, mientras están abiertas.
- Los roles y su matriz de permisos siguen siendo fijos (ADR 0008); lo que se parametriza de cada persona es su
  especialidad, teléfono, puesto, coste por hora y notas.
- Nadie se quita a sí mismo el rol de administrador ni se desactiva. Desactivar a alguien cierra sus sesiones.
- El administrador puede «ver como» cualquier persona activa, en solo lectura.
- Quien ayuda en una orden (ayudante) la ve y apunta en ella sus horas, aunque no sea la persona asignada.
- Si la máquina tiene riesgos, consignación o EPI apuntados, o la orden pide permiso de trabajo, el técnico confirma
  la seguridad al empezar y queda quién y cuándo. Un permiso de trabajo lo autoriza quien planifica.
- Las fotos y documentos de una orden los sube quien puede avisar y la ve; los de una máquina, quien puede cambiarla.
  Cada persona borra lo suyo; quien planifica (o cambia máquinas) puede borrar cualquiera.
- Una acción de mejora solo la cierra su responsable o quien planifica; la eficacia se valora cuando está hecha.
- Quien pone el presupuesto de un proveedor no aprueba su propio gasto; desde el umbral de doble aprobación de la
  organización hacen falta dos personas distintas con `compras.aprobar`.

Ficha breve de una persona (`GET /api/personas/{id}`, la que sale al pulsar su nombre): la ve cualquiera de la
organización, sin permiso propio. Lleva nombre, puesto, rol, especialidad, funciones, organización y correo. El teléfono
solo lo ve quien tiene `ordenes.planificar` o `usuarios.gestionar`; la última conexión y el enlace a la ficha completa,
quien tiene `usuarios.gestionar`. Solo hay ficha de las personas de la organización y de las de arriba.
