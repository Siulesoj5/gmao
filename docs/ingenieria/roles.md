# Roles y permisos

La fuente de verdad es `gmao/apps/server/src/features/usuarios/domain/roles.ts`. Esta tabla la resume.

| Permiso                                                         | Administrador | Responsable | Técnico | Operador | Consulta |
| --------------------------------------------------------------- | :-----------: | :---------: | :-----: | :------: | :------: |
| Gestionar personas (`usuarios.gestionar`)                       |       ✓       |             |         |          |          |
| Configuración (`ajustes.gestionar`)                             |       ✓       |             |         |          |          |
| Ver máquinas (`activos.ver`)                                    |       ✓       |      ✓      |    ✓    |    ✓     |    ✓     |
| Dar de alta y cambiar máquinas (`activos.editar`)               |       ✓       |      ✓      |         |          |          |
| Registrar horas de uso (`uso.registrar`)                        |       ✓       |      ✓      |    ✓    |    ✓     |          |
| Ver todas las órdenes (`ordenes.ver_todas`)                     |       ✓       |      ✓      |    ✓    |          |    ✓     |
| Avisar de una avería (`ordenes.avisar`)                         |       ✓       |      ✓      |    ✓    |    ✓     |          |
| Aprobar, asignar, validar y cancelar (`ordenes.planificar`)     |       ✓       |      ✓      |         |          |          |
| Ejecutar y cerrar el parte (`ordenes.ejecutar`)                 |       ✓       |      ✓      |    ✓    |          |          |
| Ver planes preventivos (`preventivo.ver`)                       |       ✓       |      ✓      |    ✓    |          |    ✓     |
| Gestionar planes preventivos (`preventivo.gestionar`)           |       ✓       |      ✓      |         |          |          |
| Ver la taxonomía (`taxonomia.ver`)                              |       ✓       |      ✓      |    ✓    |    ✓     |    ✓     |
| Ver indicadores y gráficas (`indicadores.ver`)                  |       ✓       |      ✓      |    ✓    |          |    ✓     |
| Editar las tablas maestras (`maestros.gestionar`)               |       ✓       |             |         |          |          |
| Ver proveedores y sus estadísticas (`proveedores.ver`)          |       ✓       |      ✓      |    ✓    |          |    ✓     |
| Ver el almacén (`almacen.ver`)                                  |       ✓       |      ✓      |    ✓    |          |    ✓     |
| Sacar repuestos para una orden (`almacen.consumir`)             |       ✓       |      ✓      |    ✓    |          |          |
| Repuestos, pedidos, entradas e inventario (`almacen.gestionar`) |       ✓       |      ✓      |         |          |          |
| Apuntar medidas de los puntos de medida (`preventivo.medir`)    |       ✓       |      ✓      |    ✓    |          |          |

Reglas añadidas:

- Un técnico solo ejecuta las órdenes asignadas a él. El responsable y el administrador pueden hacerlo por cualquiera.
- El operador solo ve sus propios avisos. Lo que crea es siempre un aviso correctivo, que el responsable aprueba.
- Técnicos y operadores tienen una especialidad. Las especialidades son una tabla maestra que el administrador
  edita; de partida: mecánica, eléctrica, automatización, neumática e hidráulica, lubricación y general.
- Tablas maestras (ubicaciones, almacenes, especialidades, familias de repuesto, magnitudes, proveedores y la
  codificación de averías) solo las cambia el administrador. Un código en uso no se borra: se da de baja y deja de
  ofrecerse, pero lo ya registrado lo conserva.
- Un técnico solo saca o devuelve repuestos de las órdenes asignadas a él, mientras están abiertas.
- Los roles y su matriz de permisos siguen siendo fijos (ADR 0008); lo que se parametriza de cada persona es su
  especialidad, teléfono, puesto, coste por hora y notas.
- Nadie se quita a sí mismo el rol de administrador ni se desactiva. Desactivar a alguien cierra sus sesiones.
- El administrador puede «ver como» cualquier persona activa, en solo lectura.
