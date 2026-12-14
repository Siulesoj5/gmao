# Roles y permisos

La fuente de verdad es `gmao/apps/server/src/features/usuarios/domain/roles.ts`. Esta tabla la resume.

| Permiso                                                     | Administrador | Responsable | Técnico | Operador | Consulta |
| ----------------------------------------------------------- | :-----------: | :---------: | :-----: | :------: | :------: |
| Gestionar personas (`usuarios.gestionar`)                   |       ✓       |             |         |          |          |
| Configuración (`ajustes.gestionar`)                         |       ✓       |             |         |          |          |
| Ver máquinas (`activos.ver`)                                |       ✓       |      ✓      |    ✓    |    ✓     |    ✓     |
| Dar de alta y cambiar máquinas (`activos.editar`)           |       ✓       |      ✓      |         |          |          |
| Registrar horas de uso (`uso.registrar`)                    |       ✓       |      ✓      |    ✓    |    ✓     |          |
| Ver todas las órdenes (`ordenes.ver_todas`)                 |       ✓       |      ✓      |    ✓    |          |    ✓     |
| Avisar de una avería (`ordenes.avisar`)                     |       ✓       |      ✓      |    ✓    |    ✓     |          |
| Aprobar, asignar, validar y cancelar (`ordenes.planificar`) |       ✓       |      ✓      |         |          |          |
| Ejecutar y cerrar el parte (`ordenes.ejecutar`)             |       ✓       |      ✓      |    ✓    |          |          |
| Ver planes preventivos (`preventivo.ver`)                   |       ✓       |      ✓      |    ✓    |          |    ✓     |
| Gestionar planes preventivos (`preventivo.gestionar`)       |       ✓       |      ✓      |         |          |          |
| Ver la taxonomía (`taxonomia.ver`)                          |       ✓       |      ✓      |    ✓    |    ✓     |    ✓     |
| Ver indicadores y gráficas (`indicadores.ver`)              |       ✓       |      ✓      |    ✓    |          |    ✓     |

Reglas añadidas:

- Un técnico solo ejecuta las órdenes asignadas a él. El responsable y el administrador pueden hacerlo por cualquiera.
- El operador solo ve sus propios avisos. Lo que crea es siempre un aviso correctivo, que el responsable aprueba.
- Técnicos y operadores tienen una especialidad: mecánica, eléctrica, automatización, neumática e hidráulica,
  lubricación o general.
- Nadie se quita a sí mismo el rol de administrador ni se desactiva. Desactivar a alguien cierra sus sesiones.
- El administrador puede «ver como» cualquier persona activa, en solo lectura.
