# 0042. Consola de administración por ámbito

- Estado: Aceptada
- Fecha: 2026-12-30

## Contexto

La administración estaba repartida entre varias pantallas (organizaciones, personas, roles, configuración,
auditoría, cuentas técnicas, tareas automáticas, soporte, derecho de uso). Cada una comprobaba sus permisos, pero no
había un sitio que dijera a cada administrador qué puede hacer y cómo está lo suyo.

## Decisión

- **Una consola por persona.** `GET /api/consola` da las partes de la administración que puede usar quien pregunta,
  con las acciones que puede hacer en cada una y un resumen (personas, invitaciones pendientes, roles, cuentas
  técnicas, intentos denegados, tareas con fallos, solicitudes de soporte, si el derecho se puede cambiar).
- **Solo lo autorizado, contado en su ámbito.** Una parte o una acción sin permiso no sale. Los resúmenes se cuentan en
  la organización en la que trabaja y en las que administra o audita, nunca en las demás. Dos administradores de
  plantas distintas ven datos distintos, y la central ve acciones que una planta no ve (cambiar el derecho de uso,
  los ajustes de la instalación, las tareas automáticas).
- **La consola solo enseña.** Cada enlace lleva a la pantalla de siempre, que vuelve a comprobar los permisos.

## Alternativas

- **Esconder entradas del menú y nada más.** Ya se hace, pero no dice cómo está cada parte ni qué acciones hay dentro.

## Consecuencias

- Una parte nueva de la administración tiene que añadirse también a la consola (con su permiso y su resumen).
