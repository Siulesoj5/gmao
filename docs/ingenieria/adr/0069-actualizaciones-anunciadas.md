# 0069. Actualizaciones anunciadas, ventanas por organización y versión en marcha

- Estado: Aceptada
- Fecha: 2026-12-31

## Contexto

Las versiones se clasifican y se publican ([0064](0064-versiones-y-retirada.md)), y las migraciones se ensayan antes
de aplicarlas ([0065](0065-migraciones-ensayadas.md)). Pero las organizaciones no sabían cuándo se iba a actualizar,
no podían decir cuándo les venía mejor y nada comprobaba que una actualización anunciada se había instalado de verdad.

Hay un límite que no se puede saltar: una instalación es un solo Worker con un solo código. No se puede instalar una
versión a unas organizaciones y a otras no.

## Decisión

- **Ventanas** (`ventanas_actualizacion`). Cada organización dice qué días y de qué hora a qué hora prefiere que se
  actualice, en cuartos de hora y en la hora de la instalación (la zona del calendario de la central). Una ventana
  puede pasar de la medianoche. La de la organización central es el límite de la instalación: la de cada organización
  tiene que caber dentro.
- **Anuncios** (`actualizaciones`). Quien administra la instalación anuncia la versión (posterior a la instalada), el
  tipo, qué trae y cuándo se instalará. Una actualización normal:
  - va con 24 horas de aviso como poco;
  - dice con qué se ha comprobado antes (el ensayo de migraciones, la instalación de pruebas);
  - cae dentro de la ventana de la instalación.
- **Aviso a las organizaciones.** Se avisa a quien administra cada organización real. Si el momento cae fuera de la
  ventana de una organización, se le dice, y la respuesta lo lista para quien anuncia: no se puede esperar por ella sola.
- **Emergencia**: una corrección de seguridad o urgente puede ir cuando haga falta, sin aviso ni ventana, pero con su
  motivo. Queda en la auditoría como emergencia.
- **Cancelar**, con motivo, mientras no esté instalada. Se avisa a las organizaciones.
- **La versión en marcha manda** (`versiones_instaladas`). Cada hora, la tarea `version` apunta la versión que está
  funcionando, con el identificador del despliegue de Cloudflare. Es la única forma de dar una actualización por hecha:
  las anunciadas hasta esa versión pasan a instaladas y se avisa a las organizaciones. Si una anunciada lleva más de un
  día pasada sin instalarse, se avisa a la central. El historial no se cambia ni se borra.
- **Lo que hay que hacer para instalar** no cambia: está en `despliegue.md` (pruebas primero, migraciones ensayadas,
  producción después; [0068](0068-ambitos-de-entorno.md)).

## Consecuencias

- Las organizaciones saben qué viene y cuándo, y el programa sabe qué hay de verdad en marcha.
- El despliegue piloto es la instalación de pruebas. Escalonar por organizaciones dentro de una instalación no se puede
  con un solo Worker: haría falta una instalación por grupo de organizaciones o despliegues graduales de Cloudflare por
  porcentaje, que reparten peticiones y no organizaciones.
- La ventana es una preferencia para planificar, no un bloqueo: el despliegue lo hace una persona.
