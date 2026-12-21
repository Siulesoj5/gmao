# 0008. Cinco roles con permisos, comprobados en el servidor

- Estado: Aceptada
- Fecha: 2026-12-14

## Contexto

En un taller trabajan perfiles distintos: quien usa las máquinas, quien las repara, quien organiza el mantenimiento y
quien solo necesita ver cómo va. No todos deben poder hacer lo mismo, y los datos de fallos tienen que ser fiables.

## Decisión

Cinco roles (`features/usuarios/domain/roles.ts`) y una lista de permisos. Cada rol es un conjunto de permisos:

| Rol                          | Para quién                                         | Puede                                                                                     |
| ---------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Administrador                | Quien instala el programa                          | Todo, más personas y configuración                                                        |
| Responsable de mantenimiento | Jefe de mantenimiento, supervisor                  | Aprobar avisos, planificar y asignar, validar cierres, máquinas y preventivo, indicadores |
| Técnico de mantenimiento     | Mecánico, electricista…                            | Ver todas las órdenes, ejecutar las suyas y cerrarlas con la taxonomía, avisar            |
| Operador de máquina          | Quien trabaja con la máquina (alumnado, operarios) | Avisar de averías y registrar horas de uso; ve solo sus avisos                            |
| Solo consulta                | Dirección, auditoría, tutoría                      | Verlo todo sin cambiar nada                                                               |

Técnicos y operadores llevan además una especialidad (mecánica, eléctrica, automatización, neumática e hidráulica,
lubricación o general) para repartir el trabajo.

Las rutas comprueban permisos, nunca roles (`requirePermiso`, `conPermiso`). La pantalla recibe la lista de permisos en
`/api/yo` y solo esconde lo que no se puede usar: quien decide es siempre el servidor. Un administrador puede «ver como»
otra persona, en solo lectura, para revisar lo que ve cada rol.

## Alternativas

- Permisos sueltos por persona: más flexible, pero nadie sabe qué puede hacer cada uno.
- Comprobar en la pantalla: cualquiera con el navegador se lo salta.

## Consecuencias

Añadir un rol es añadir una fila a la matriz. Las pruebas de la API comprueban, para cada rol, lo que puede y lo que no.
